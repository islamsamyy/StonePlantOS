import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import {
  fmt,
  fmtInt,
  fmtDate,
  type OperationKpiRow,
  type RollerDrumKpiRow,
  type RollerGrooveSetKpiRow,
} from "@/lib/kpi";
import { formatMoney } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";
import {
  computeDrumHealth,
  computeGrooveCostAnalytics,
  computeGrooveQualityCorrelation,
  computeGrooveSetHealth,
} from "@/lib/analytics/groove-intelligence";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL, translateStatus } from "@/lib/i18n";
import {
  GrooveSetInlineEditForm,
  LogGrooveEventForm,
  MountSwapDrumForm,
} from "../GrooveForms";
import { GrooveQualityPanel } from "../GrooveQualityPanel";
import { RollerGrooveMapPanel } from "../RollerGrooveMapPanel";
import {
  buildDefaultDrumUnits,
  DX3623J_80_SPEC,
  type DrumUnitPosition,
  type DrumUnitSpec,
  type GrooveConditionStatus,
  type GrooveStateRecord,
  type SetWearMeta,
} from "@/lib/roller-groove-map";

export const dynamic = "force-dynamic";

export default async function DrumDetailPage({
  params,
}: {
  params: Promise<{ serial: string }>;
}) {
  const { serial: rawSerial } = await params;
  const serial = decodeURIComponent(rawSerial);

  const [profile, supabase, locale, platformConfig] = await Promise.all([
    getCurrentProfile(),
    createUserServerClient(),
    getDashboardLocale(),
    getPlatformConfig(),
  ]);
  const l = createL(locale);

  const canManage =
    profile?.role === "admin" || profile?.role === "supervisor";
  const canInspect = canManage || profile?.role === "operator";
  const canViewCosts =
    profile?.role === "admin" ||
    profile?.role === "supervisor" ||
    profile?.role === "accountant";

  const { data: drumData } = await supabase
    .from("roller_drum_kpis")
    .select("*")
    .eq("serial", serial)
    .maybeSingle();

  if (!drumData || drumData.drum_id === null) {
    notFound();
  }

  const drum = drumData as RollerDrumKpiRow;
  const drumId = drum.drum_id!;

  const [setsRes, eventsRes, costEventsRes, opsRes, opDiamRes, machinesRes, unitsRes] = await Promise.all([
    supabase
      .from("roller_groove_set_kpis")
      .select("*")
      .eq("drum_id", drumId)
      .order("groove_set", { ascending: true }),
    supabase
      .from("roller_groove_events")
      .select("*")
      .eq("drum_id", drumId)
      .order("performed_at", { ascending: false })
      .limit(100),
    supabase
      .from("roller_groove_events")
      .select("drum_id, event_type, cost")
      .eq("drum_id", drumId),
    supabase
      .from("operation_kpis")
      .select("*")
      .eq("roller_drum_id", drumId)
      .order("started_at", { ascending: false })
      .limit(200),
    supabase
      .from("operation_details")
      .select("roller_diameter_mm")
      .eq("roller_drum_id", drumId)
      .not("roller_diameter_mm", "is", null)
      .order("operation_id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("machines")
      .select("code, name")
      .neq("status", "retired")
      .order("code", { ascending: true }),
    supabase
      .from("roller_drum_units")
      .select("id, assembly_drum_id, position, label, unit_serial, set1_start_groove, current_diameter_mm, status, notes")
      .eq("assembly_drum_id", drumId),
  ]);

  const rawUnits = !unitsRes.error && (unitsRes.data?.length ?? 0) > 0 ? unitsRes.data! : [];
  const unitsPersisted = rawUnits.length > 0;
  const drumUnits: DrumUnitSpec[] = unitsPersisted
    ? rawUnits.map((u) => ({
        id: u.id,
        assembly_drum_id: u.assembly_drum_id,
        position: u.position as DrumUnitPosition,
        label: u.label,
        unit_serial: u.unit_serial,
        set1_start_groove: u.set1_start_groove,
        current_diameter_mm: u.current_diameter_mm,
        status: u.status,
        notes: u.notes,
      }))
    : buildDefaultDrumUnits(drumId, drum.serial ?? serial, drum.current_diameter_mm ?? DX3623J_80_SPEC.initialDiameterMm);

  const unitIds = unitsPersisted ? drumUnits.map((u) => u.id) : [];
  const grooveStatesRes =
    unitIds.length > 0
      ? await supabase
          .from("roller_groove_states")
          .select("id, drum_unit_id, groove_no, status, measured_depth_mm, last_operation_id, notes, updated_by, updated_at")
          .in("drum_unit_id", unitIds)
      : { data: [], error: null };

  const initialGrooveStates: GrooveStateRecord[] =
    !grooveStatesRes.error && grooveStatesRes.data
      ? grooveStatesRes.data.map((s) => ({
          id: s.id,
          drum_unit_id: s.drum_unit_id,
          groove_no: s.groove_no,
          status: s.status as GrooveConditionStatus,
          measured_depth_mm: s.measured_depth_mm,
          last_operation_id: s.last_operation_id,
          notes: s.notes,
          updated_by: s.updated_by,
          updated_at: s.updated_at,
        }))
      : [];

  const grooveSets = (setsRes.data ?? []) as RollerGrooveSetKpiRow[];
  const events = eventsRes.data ?? [];
  const operations = (opsRes.data ?? []) as OperationKpiRow[];
  const opIds = operations
    .map((o) => o.operation_id)
    .filter((id): id is number => id !== null);

  const [qcRes, stopsRes] =
    opIds.length > 0
      ? await Promise.all([
          supabase
            .from("quality_records")
            .select(
              "operation_id, target_thickness_mm, measured_min_mm, measured_max_mm, bow_deflection_mm, rejected_slabs, status"
            )
            .in("operation_id", opIds),
          supabase
            .from("operation_stops")
            .select("operation_id, category, reason, duration_min")
            .in("operation_id", opIds),
        ])
      : [{ data: [] }, { data: [] }];

  const latestOpDiameter =
    opDiamRes.data?.roller_diameter_mm !== null &&
    opDiamRes.data?.roller_diameter_mm !== undefined
      ? Number(opDiamRes.data.roller_diameter_mm)
      : null;

  const health = computeDrumHealth(drum, latestOpDiameter);
  const correlation = computeGrooveQualityCorrelation({
    grooveSets,
    operations,
    qualityRecords: qcRes.data ?? [],
    stops: stopsRes.data ?? [],
  });
  const costSummary = computeGrooveCostAnalytics(
    [drum],
    (costEventsRes.data ?? []).map((e) => ({
      drum_id: e.drum_id,
      event_type: e.event_type,
      cost: e.cost,
    }))
  );
  const drumCost = costSummary.perDrum[0];
  const loc = platformConfig.localization_config;
  const money = (v: number | null | undefined, decimals?: number) =>
    formatMoney(v, loc, decimals !== undefined ? { decimals } : undefined);

  const coatingColor =
    health.riskTier === "critical"
      ? "bg-error"
      : health.riskTier === "warning"
      ? "bg-amber-400"
      : "bg-emerald-500";

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1600px] mx-auto w-full">
      {/* Breadcrumb + Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/dashboard/grooves"
            className="font-mono text-xs text-secondary hover:underline"
          >
            ← {l("Back to Roller Drums & Grooves", "العودة لإدارة الرولر والأخاديد")}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline-md text-2xl font-bold text-on-surface font-mono">
              {drum.serial}
            </h1>
            <span className="px-2.5 py-0.5 rounded text-xs font-mono uppercase font-semibold bg-secondary/15 text-secondary">
              {translateStatus(drum.status ?? "", locale)}
            </span>
            {drum.mounted_machine_code && (
              <span className="px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-emerald-500/15 text-emerald-400">
                {drum.mounted_machine_code}
              </span>
            )}
          </div>
          <p className="text-xs text-outline">
            {drum.name} · {drum.coating_material}
            {drum.manufacturer ? ` · ${drum.manufacturer}` : ""}
          </p>
        </div>

        {canManage && (
          <MountSwapDrumForm drum={drum} machines={machinesRes.data ?? []} />
        )}
      </div>

      {/* Diameter Advisory Banner */}
      {health.hasDiameterAdvisory && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl px-4 py-3 font-mono text-xs text-amber-400">
          ⚠{" "}
          {l(
            `Latest operation sheet reported roller diameter ${fmt(latestOpDiameter, 1)} mm vs. drum ledger ${fmt(drum.current_diameter_mm, 1)} mm (Δ ${fmt(health.diameterDiscrepancyMm, 1)} mm). Log a caliper inspection below to calibrate.`,
            `أفادت آخر ورقة تشغيل بقطر ${fmt(latestOpDiameter, 1)} مم مقارنة بالسجل ${fmt(drum.current_diameter_mm, 1)} مم (فارق ${fmt(health.diameterDiscrepancyMm, 1)} مم). يرجى تسجيل فحص لمعايرة القطر.`
          )}
        </div>
      )}

      {/* Drum Metrics & Coating Diameter Gauge */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-sm">
        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-2">
          <span className="text-[10px] uppercase font-mono text-outline">
            {l("Polyurethane Coating Diameter", "قطر طبقة البولي يوريثان")}
          </span>
          <div className="flex items-baseline justify-between font-mono">
            <span className="text-2xl font-bold text-on-surface">
              {fmt(drum.current_diameter_mm, 1)} mm
            </span>
            <span className="text-sm font-semibold text-secondary">
              {fmt(health.coatingLifePct, 0)}%
            </span>
          </div>
          <div className="h-2.5 w-full bg-surface-container-lowest rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${coatingColor}`}
              style={{ width: `${health.coatingLifePct}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-outline">
            <span>{l("Min:", "الأدنى:")} {fmt(drum.min_diameter_mm, 1)}</span>
            <span>{l("Init:", "الابتدائي:")} {fmt(drum.initial_diameter_mm, 1)}</span>
          </div>
        </div>

        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 font-mono space-y-1">
          <span className="text-[10px] uppercase text-outline">
            {l("Regrooves Remaining", "التخديدات المتبقية")}
          </span>
          <div className="text-2xl font-bold text-on-surface">
            {fmtInt(health.estimatedRegroovesLeft)}
          </div>
          <div className="text-[11px] text-outline">
            {fmt(health.coatingRemainingMm, 1, "mm")} {l("usable coat", "متبقي")} ·{" "}
            {fmt(drum.regroove_depth_loss_mm, 1)} mm/{l("pass", "مرة")}
          </div>
          <div className="text-[11px] text-on-surface-variant">
            {fmtInt(drum.regroove_events_count)} {l("regrooves", "تخديد")} ·{" "}
            {fmtInt(drum.recoat_events_count)} {l("recoats", "تلبيس")}
          </div>
        </div>

        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 font-mono space-y-1">
          <span className="text-[10px] uppercase text-outline">
            {l("Cumulative Production", "الإنتاج التراكمي")}
          </span>
          <div className="text-2xl font-bold text-emerald-400">
            {fmt(drum.total_area_m2, 1, "m²")}
          </div>
          <div className="text-[11px] text-outline">
            {fmtInt(drum.total_operations)} {l("operations", "عملية")} ·{" "}
            {fmt(drum.total_hours, 1, "h")}
          </div>
          <div className="text-[11px] text-on-surface-variant">
            {l("Last used:", "آخر استخدام:")} {fmtDate(drum.last_used_at)}
          </div>
        </div>

        <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 font-mono space-y-1">
          <span className="text-[10px] uppercase text-outline">
            {canViewCosts
              ? l("Lifecycle Cost & Amortization", "تكلفة دورة الحياة والإهلاك")
              : l("Last Inspected", "آخر فحص")}
          </span>
          <div className="text-2xl font-bold text-tertiary">
            {canViewCosts
              ? formatMoney(drumCost?.amortizedCostPerM2, loc, { decimals: 2, suffix: "/m²" })
              : fmtDate(drum.last_inspected_at)}
          </div>
          {canViewCosts && (
            <>
              <div className="text-[11px] text-outline">
                {l("Total:", "الإجمالي:")} {money(drumCost?.lifecycleCost, 0)} (
                {l("Service:", "صيانة:")} {money(drumCost?.serviceCost, 0)})
              </div>
              <div className="text-[11px] text-on-surface-variant">
                {l("Projected EOL:", "المتوقع بنهاية العمر:")}{" "}
                {formatMoney(drumCost?.projectedCostPerM2AtEndOfLife, loc, { decimals: 2, suffix: "/m²" })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4-Drum × 736-Groove Interactive Map & Centered-Block Control */}
      <div id="groove-map">
        <RollerGrooveMapPanel
          assemblyDrumId={drumId}
          assemblySerial={drum.serial ?? serial}
          totalGrooves={drum.total_grooves ?? DX3623J_80_SPEC.totalGrooves}
          setsCount={
            (drum.total_grooves ?? DX3623J_80_SPEC.totalGrooves) === 736 &&
            drum.groove_sets_count === 7
              ? DX3623J_80_SPEC.defaultGrooveSetsCount
              : (drum.groove_sets_count ?? DX3623J_80_SPEC.defaultGrooveSetsCount)
          }
          slotPitchMm={drum.slot_pitch_mm ?? DX3623J_80_SPEC.slotPitchMm}
          drawingNo={drum.drawing_no ?? DX3623J_80_SPEC.drawingNo}
          coreDiameterMm={drum.core_diameter_mm ?? DX3623J_80_SPEC.coreDiameterMm}
          initialUnits={drumUnits}
          unitsPersisted={unitsPersisted}
          initialGrooveStates={initialGrooveStates}
          operations={operations
            .filter((o): o is typeof o & { operation_id: number } => o.operation_id !== null)
            .map((o) => ({
              operation_id: o.operation_id,
              groove_set: o.groove_set ?? null,
              slabs: o.slabs ?? null,
              status: o.status ?? null,
              started_at: o.started_at ?? null,
            }))}
          setMetaByNumber={grooveSets.reduce<Record<number, SetWearMeta>>((acc, s) => {
            if (s.groove_set !== null) {
              acc[s.groove_set] = {
                maxUses: s.max_uses ?? 30,
                lastRegroovedAt: s.last_regrooved_at ?? null,
                status: s.status ?? "active",
              };
            }
            return acc;
          }, {})}
          canInspect={canInspect}
          canManage={canManage}
        />
      </div>

      {/* Log Event Form Pre-selected to This Drum */}
      {canInspect && (
        <LogGrooveEventForm
          drums={[drum]}
          grooveSets={grooveSets}
          defaultDrumId={drumId}
          canManageAll={canManage}
          conditionOptions={platformConfig.lookups_config.condition_options}
          currencySymbol={loc.currency_symbol}
        />
      )}

      {/* Drum's Groove Sets */}
      <section className="space-y-2">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {l(`Groove Sets on ${drum.serial}`, `مجموعات الأخاديد على ${drum.serial}`)}
        </h2>
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2">{l("Set #", "المجموعة")}</th>
                <th className="px-4 py-2">{l("Pitch / Slab", "الخطوة / اللوح")}</th>
                <th className="px-4 py-2">{l("Uses", "الاستخدام")}</th>
                <th className="px-4 py-2">{l("Regrooves", "التخديدات")}</th>
                <th className="px-4 py-2">{l("Status", "الحالة")}</th>
                <th className="px-4 py-2">{l("Area", "المساحة")}</th>
                {canManage && <th className="px-4 py-2">{l("Configure", "تعديل")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {grooveSets.map((s) => {
                const h = computeGrooveSetHealth(s, health);
                return (
                  <tr key={s.groove_set_id}>
                    <td className="px-4 py-2.5 font-bold text-on-surface">#{s.groove_set}</td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmt(s.pitch_mm, 1)} mm · {fmt(s.target_slab_thickness_mm, 0)} mm
                    </td>
                    <td className="px-4 py-2.5 text-on-surface">
                      {h.currentUses} / {h.maxUses} ({fmt(h.useWearPct, 0)}%)
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmtInt(s.regroove_count)}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface">
                      {translateStatus(s.status ?? "", locale)}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {fmt(s.total_area_m2, 1, "m²")}
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5">
                        <GrooveSetInlineEditForm grooveSet={s} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quality & Breakage Diagnostics for This Drum */}
      <GrooveQualityPanel report={correlation} locale={locale} />

      {/* Service & Diameter Timeline */}
      <section className="space-y-2">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {l("Diameter & Service Lifecycle Timeline", "الخط الزمني للقطر وإجراءات الصيانة")}
        </h2>
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2">{l("Date", "التاريخ")}</th>
                <th className="px-4 py-2">{l("Event", "الإجراء")}</th>
                <th className="px-4 py-2">{l("Machine", "الماكينة")}</th>
                <th className="px-4 py-2">{l("Ø Before → After", "القطر قبل ← بعد")}</th>
                <th className="px-4 py-2">{l("Depth", "العمق")}</th>
                <th className="px-4 py-2">{l("Condition", "الحالة")}</th>
                {canViewCosts && <th className="px-4 py-2">{l("Cost", "التكلفة")}</th>}
                <th className="px-4 py-2">{l("Notes", "ملاحظات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-2 text-outline">{fmtDate(ev.performed_at)}</td>
                  <td className="px-4 py-2 uppercase font-semibold text-on-surface">
                    {ev.event_type}
                  </td>
                  <td className="px-4 py-2 text-secondary">{ev.machine_code ?? "—"}</td>
                  <td className="px-4 py-2 text-on-surface">
                    {fmt(ev.diameter_before_mm, 1)} → {fmt(ev.diameter_after_mm, 1)} mm
                  </td>
                  <td className="px-4 py-2 text-on-surface-variant">
                    {fmt(ev.groove_depth_mm, 1, "mm")}
                  </td>
                  <td className="px-4 py-2 text-on-surface-variant font-sans">
                    {ev.condition ?? "—"}
                  </td>
                  {canViewCosts && (
                    <td className="px-4 py-2 text-on-surface font-semibold">
                      {ev.cost > 0 ? money(ev.cost, 2) : "—"}
                    </td>
                  )}
                  <td className="px-4 py-2 text-outline font-sans">
                    {ev.notes ?? "—"}
                  </td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr>
                  <td colSpan={canViewCosts ? 8 : 7} className="px-4 py-5 text-center text-outline">
                    {l("No lifecycle events recorded yet for this drum.", "لا توجد أحداث مسجلة لهذه الأسطوانة.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Operations Linked to This Drum */}
      <section className="space-y-2">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {l("Recent Cutting Operations", "أحدث عمليات النشر المرتبطة")}
        </h2>
        <div className="bg-surface-container rounded-xl border border-outline-variant/60 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-outline-variant/60 text-[10px] uppercase text-outline bg-surface-container-low">
                <th className="px-4 py-2">{l("Op ID", "رقم العملية")}</th>
                <th className="px-4 py-2">{l("Started", "البداية")}</th>
                <th className="px-4 py-2">{l("Set / Use #", "المجموعة / الاستخدام")}</th>
                <th className="px-4 py-2">{l("Stone", "الحجر")}</th>
                <th className="px-4 py-2">{l("Area (m²)", "المساحة")}</th>
                <th className="px-4 py-2">{l("Speed", "السرعة")}</th>
                <th className="px-4 py-2">{l("Status", "الحالة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {operations.slice(0, 30).map((op) => (
                <tr key={op.operation_id}>
                  <td className="px-4 py-2">
                    <Link
                      href={`/dashboard/operations/${op.operation_id}`}
                      className="text-secondary hover:underline font-semibold"
                    >
                      #{op.operation_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-outline">{fmtDate(op.started_at)}</td>
                  <td className="px-4 py-2 text-on-surface">
                    #{op.groove_set ?? "—"} ({op.groove_use_no ?? "—"})
                  </td>
                  <td className="px-4 py-2 font-sans text-on-surface-variant">
                    {op.stone_names ?? "—"}
                  </td>
                  <td className="px-4 py-2 text-on-surface">{fmt(op.area_m2, 1)}</td>
                  <td className="px-4 py-2 text-on-surface-variant">
                    {fmt(op.rate_m2_h, 2, "m²/h")}
                  </td>
                  <td className="px-4 py-2 text-on-surface">
                    {translateStatus(op.status ?? "", locale)}
                  </td>
                </tr>
              ))}
              {operations.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-5 text-center text-outline">
                    {l("No cutting operations linked to this drum yet.", "لا توجد عمليات مرتبطة بهذه الأسطوانة بعد.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
