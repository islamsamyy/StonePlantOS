"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLocale } from "@/app/components/LocaleProvider";
import type { UserRole } from "@/lib/auth";
import {
  evaluatePreCutWireRisk,
  type WireGuardRiskLevel,
} from "@/lib/wire-break-guard";
import type { WireBreakCalibrationReport } from "@/lib/analytics/wire-break-calibration";
import {
  applyCalibratedThresholdsAction,
  upgradeArchivedWireLogsAction,
} from "./actions";

export interface LiveMachineGuardCard {
  machineCode: string;
  machineName: string;
  runningOpId: number | null;
  wireSerial: string | null;
  stoneName: string | null;
  lastSampleTs: string | null;
  riskScore: number;
  riskLevel: WireGuardRiskLevel;
  signals: {
    depthMm?: number | null;
    feedVelMmMin?: number | null;
    lineVelMS?: number | null;
    dancerPeak?: number | null;
    dancerStd?: number | null;
    tensionDriftN?: number | null;
    tensionImbalanceN?: number | null;
    steadyTorqueAvgPct?: number | null;
    torqueImbalancePct?: number | null;
    torqueFeedRatio?: number | null;
  };
}

export interface WireGuardEventItem {
  id: number;
  operation_id: number | null;
  machine_code: string;
  source: string;
  risk_score: number;
  risk_level: string;
  depth_mm: number | null;
  reasons_en: string[];
  reasons_ar: string[];
  recommended_action_en: string | null;
  recommended_action_ar: string | null;
  andon_call_id: number | null;
  triggered_at: string;
}

export interface NearMissOpItem {
  operationId: number;
  machineCode: string;
  startedAt: string | null;
  wireSerial: string | null;
  stoneName: string | null;
  resolution: string;
  peakRiskScore: number;
  peakRiskLevel: string;
  peakRiskDepthMm: number | null;
  maxDancerPeak: number | null;
  steadyTorquePeakPct: number | null;
  maxTensionDriftN: number | null;
  nearMissCount: number;
}

export interface PreCutWireOption {
  serial: string;
  lifeRemainingPct: number;
  priorBreaks: number;
  urgency: string;
}

export interface PreCutGrooveOption {
  id: number;
  machineCode: string;
  label: string;
  wearStage: "early" | "mid" | "late" | "overdue";
  useWearPct: number;
}

export interface PreCutStoneOption {
  name: string;
  hardness: number | null;
  benchmarkFeedMmMin: number | null;
  benchmarkTensionN: number;
}

function riskBadgeClass(level: string): string {
  switch (level) {
    case "critical":
      return "bg-error/15 text-error border-error/45";
    case "warning":
      return "bg-warning/15 text-warning border-warning/45";
    case "watch":
      return "bg-secondary/15 text-secondary border-secondary/45";
    default:
      return "bg-tertiary/15 text-tertiary border-tertiary/45";
  }
}

export default function WireGuardHubClient({
  userRole,
  machines,
  liveCards,
  recentEvents,
  nearMissOps,
  wireOptions,
  grooveOptions,
  stoneOptions,
  calibration,
}: {
  userRole: UserRole;
  machines: Array<{ code: string; name: string }>;
  liveCards: LiveMachineGuardCard[];
  recentEvents: WireGuardEventItem[];
  nearMissOps: NearMissOpItem[];
  wireOptions: PreCutWireOption[];
  grooveOptions: PreCutGrooveOption[];
  stoneOptions: PreCutStoneOption[];
  calibration: WireBreakCalibrationReport;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, l } = useLocale();
  const isAdminOrSup = userRole === "admin" || userRole === "supervisor";

  const initialTab =
    searchParams.get("tab") === "precut"
      ? "precut"
      : searchParams.get("tab") === "calibration"
        ? "calibration"
        : "live";
  const [activeTab, setActiveTab] = useState<"live" | "precut" | "calibration">(
    initialTab
  );
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null
  );

  // Realtime refresh when live telemetry state or guard events change
  useEffect(() => {
    let active = true;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel("wire-guard-hub-live")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "wire_guard_live_state" },
          () => {
            if (active) router.refresh();
          }
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "wire_guard_events" },
          () => {
            if (active) router.refresh();
          }
        )
        .subscribe();
    } catch {
      // Ignore offline realtime errors
    }
    return () => {
      active = false;
      if (channel) {
        try {
          createClient().removeChannel(channel);
        } catch {
          // Ignore
        }
      }
    };
  }, [router]);

  // Pre-Cut Risk Checker state
  const [selWire, setSelWire] = useState<string>(wireOptions[0]?.serial ?? "");
  const [selGrooveId, setSelGrooveId] = useState<string>(
    grooveOptions[0] ? String(grooveOptions[0].id) : ""
  );
  const [selStone, setSelStone] = useState<string>(stoneOptions[0]?.name ?? "");
  const [plannedFeed, setPlannedFeed] = useState<string>("1.7");
  const [plannedLineVel, setPlannedLineVel] = useState<string>("22");
  const [plannedTension, setPlannedTension] = useState<string>("180");

  // Calibration apply target
  const [calTargetScope, setCalTargetScope] = useState<string>("plant");

  const preCutEval = useMemo(() => {
    const wire = wireOptions.find((w) => w.serial === selWire);
    const groove = grooveOptions.find((g) => String(g.id) === selGrooveId);
    const stone = stoneOptions.find((s) => s.name === selStone);
    return evaluatePreCutWireRisk({
      wireLifeRemainingPct: wire?.lifeRemainingPct ?? null,
      wirePriorBreaks: wire?.priorBreaks ?? 0,
      grooveWearStage: groove?.wearStage ?? null,
      grooveUseWearPct: groove?.useWearPct ?? null,
      stoneName: stone?.name ?? (selStone || null),
      stoneHardness: stone?.hardness ?? null,
      plannedFeedVelMmMin: Number(plannedFeed) || null,
      plannedLineVelMS: Number(plannedLineVel) || null,
      plannedTensionN: Number(plannedTension) || null,
      benchmarkBreakFreeFeedMmMin: stone?.benchmarkFeedMmMin ?? 1.65,
      benchmarkBreakFreeTensionN: stone?.benchmarkTensionN ?? 180,
    });
  }, [
    wireOptions,
    grooveOptions,
    stoneOptions,
    selWire,
    selGrooveId,
    selStone,
    plannedFeed,
    plannedLineVel,
    plannedTension,
  ]);

  const handleApplyCalibration = () => {
    setFeedback(null);
    startTransition(async () => {
      // For machine-specific overrides, persist only actually calibrated channels so
      // uncalibrated channels continue inheriting plant defaults cleanly.
      const payloadThresholds: Record<string, number> =
        calTargetScope === "plant"
          ? { ...calibration.recommendedThresholds }
          : {};
      if (calTargetScope !== "plant") {
        for (const ch of calibration.channels) {
          if (ch.calibrated) {
            payloadThresholds[ch.warnKey] = ch.recommendedWarn;
            payloadThresholds[ch.critKey] = ch.recommendedCrit;
          }
        }
        if (Object.keys(payloadThresholds).length === 0) {
          setFeedback({
            ok: false,
            msg: l(
              "No calibrated high-res channels available yet for a machine override. Upgrade archived logs first.",
              "لا توجد قنوات معايرة عالية الدقة بعد لتخصيص ماكينة. قم بترقية اللوجات المؤرشفة أولاً."
            ),
          });
          return;
        }
      }
      const res = await applyCalibratedThresholdsAction({
        scope: calTargetScope,
        thresholds: payloadThresholds,
      });
      setFeedback({ ok: res.ok, msg: res.message });
      if (res.ok) router.refresh();
    });
  };

  const handleUpgradeArchived = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await upgradeArchivedWireLogsAction({ limit: 10 });
      setFeedback({ ok: res.ok, msg: res.message });
      if (res.ok) router.refresh();
    });
  };

  const riskLabel = (level: string) => {
    switch (level) {
      case "critical":
        return l("CRITICAL — STOP SAW", "حرج — أوقف الماكينة");
      case "warning":
        return l("WARNING — SLOW FEED", "تحذير — خفّض النزول");
      case "watch":
        return l("WATCH", "مراقبة");
      default:
        return l("SAFE", "آمن");
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant/60 pb-3">
        {(
          [
            {
              id: "live",
              icon: "sensors",
              label: l("Live Guard & Near-Misses", "المراقبة الحية والإنذارات القريبة"),
            },
            {
              id: "precut",
              icon: "checklist_rtl",
              label: l("Pre-Cut Risk Checker", "فحص خطورة ما قبل القصة"),
            },
            {
              id: "calibration",
              icon: "tune",
              label: l(
                "Pre-Break Forensics & Calibration",
                "تحليل ما قبل الانقطاع والمعايرة"
              ),
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? "bg-secondary text-on-secondary shadow-sm"
                : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container border border-outline-variant/50"
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">
              {tab.icon}
            </span>
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.ok
              ? "bg-tertiary/10 border-tertiary/40 text-tertiary"
              : "bg-error/10 border-error/40 text-error"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* TAB 1: LIVE GUARD & NEAR-MISSES */}
      {activeTab === "live" && (
        <div className="space-y-6">
          {/* Active Machine Risk Gauges */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                {l("Live Machine Wire Stability", "استقرار السلك اللحظي للماكينات")}
              </h2>
              <Link
                href="/dashboard/settings"
                className="text-xs font-semibold text-secondary hover:underline inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">
                  settings
                </span>
                {l("Configure Thresholds", "تعديل العتبات")}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {liveCards.map((card) => (
                <div
                  key={card.machineCode}
                  className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-secondary">
                          {card.machineCode}
                        </span>
                        <span className="text-sm font-bold text-on-surface">
                          {card.machineName}
                        </span>
                      </div>
                      <p className="text-xs text-outline mt-0.5">
                        {card.runningOpId
                          ? l(
                              `Running OP #${card.runningOpId} · ${card.stoneName || "Stone"} · ${card.wireSerial || "Wire"}`,
                              `قصة نشطة #${card.runningOpId} · ${card.stoneName || "حجر"} · ${card.wireSerial || "سلك"}`
                            )
                          : l(
                              "No running cut open — operator must start cut first",
                              "لا توجد قصة نشطة — يجب على المشغل فتح العملية أولاً"
                            )}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold ${riskBadgeClass(
                        card.riskLevel
                      )}`}
                    >
                      {Math.round(card.riskScore)}/100 · {riskLabel(card.riskLevel)}
                    </span>
                  </div>

                  {/* Risk bar */}
                  <div className="h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        card.riskLevel === "critical"
                          ? "bg-error"
                          : card.riskLevel === "warning"
                            ? "bg-warning"
                            : card.riskLevel === "watch"
                              ? "bg-secondary"
                              : "bg-tertiary"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, card.riskScore))}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
                    <div className="rounded-lg bg-surface-container p-2">
                      <div className="text-[10px] text-outline">
                        {l("Dancer Peak", "ذروة الدانسر")}
                      </div>
                      <div className="text-sm font-bold text-on-surface">
                        {card.signals.dancerPeak !== null &&
                        card.signals.dancerPeak !== undefined
                          ? card.signals.dancerPeak.toFixed(2)
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-container p-2">
                      <div className="text-[10px] text-outline">
                        {l("Steady Torque", "العزم الثابت")}
                      </div>
                      <div className="text-sm font-bold text-on-surface">
                        {card.signals.steadyTorqueAvgPct !== null &&
                        card.signals.steadyTorqueAvgPct !== undefined
                          ? `${card.signals.steadyTorqueAvgPct.toFixed(1)}%`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-container p-2">
                      <div className="text-[10px] text-outline">
                        {l("Tension Drift", "انحراف الشد")}
                      </div>
                      <div className="text-sm font-bold text-on-surface">
                        {card.signals.tensionDriftN !== null &&
                        card.signals.tensionDriftN !== undefined
                          ? `±${card.signals.tensionDriftN.toFixed(1)}N`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-outline font-mono pt-1 border-t border-outline-variant/40">
                    <span>
                      {l("Depth:", "العمق:")}{" "}
                      {card.signals.depthMm !== null &&
                      card.signals.depthMm !== undefined
                        ? `${Math.round(card.signals.depthMm)} mm`
                        : "—"}
                    </span>
                    <span>
                      {l("Last 5s:", "آخر قراءة:")}{" "}
                      {card.lastSampleTs
                        ? card.lastSampleTs.replace("T", " ").slice(11, 19)
                        : l("Waiting", "بانتظار البث")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Live & CSV Guard Events */}
          <section className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3">
            <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              {l(
                "Recent Wire Break Guard Alerts & Triggers",
                "أحدث تنبيهات وإنذارات حماية السلك"
              )}
            </h2>
            {recentEvents.length === 0 ? (
              <p className="text-xs text-outline py-4">
                {l(
                  "No high-risk Wire Break Guard events recorded yet. Upload a machine CSV or connect the Live Edge Agent.",
                  "لا توجد أحداث خطر مسجلة حالياً. ارفع ملف لوج ماكينة أو شغّل سكريبت البث اللايف."
                )}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-outline border-b border-outline-variant/50 text-start">
                      <th className="py-2 pe-3 text-start">{l("Time", "الوقت")}</th>
                      <th className="py-2 pe-3 text-start">{l("Machine / Op", "الماكينة / العملية")}</th>
                      <th className="py-2 pe-3 text-start">{l("Source", "المصدر")}</th>
                      <th className="py-2 pe-3 text-start">{l("Risk", "الخطورة")}</th>
                      <th className="py-2 pe-3 text-start">{l("Depth", "العمق")}</th>
                      <th className="py-2 text-start">{l("Root Cause & Action", "السبب والإجراء")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {recentEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-surface-container/40">
                        <td className="py-2.5 pe-3 font-mono whitespace-nowrap">
                          {ev.triggered_at.replace("T", " ").slice(0, 19)}
                        </td>
                        <td className="py-2.5 pe-3 font-mono whitespace-nowrap">
                          {ev.machine_code}
                          {ev.operation_id && (
                            <>
                              {" · "}
                              <Link
                                href={`/dashboard/operations/${ev.operation_id}`}
                                className="text-secondary hover:underline font-bold"
                              >
                                OP #{ev.operation_id}
                              </Link>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 pe-3 font-mono uppercase text-[10px]">
                          {ev.source === "live"
                            ? l("LIVE", "مباشر")
                            : l("CSV", "ملف CSV")}
                        </td>
                        <td className="py-2.5 pe-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${riskBadgeClass(
                              ev.risk_level
                            )}`}
                          >
                            {Math.round(ev.risk_score)}% · {ev.risk_level}
                          </span>
                        </td>
                        <td className="py-2.5 pe-3 font-mono whitespace-nowrap">
                          {ev.depth_mm !== null ? `${Math.round(ev.depth_mm)} mm` : "—"}
                        </td>
                        <td className="py-2.5">
                          <div className="font-semibold text-on-surface">
                            {(locale === "ar" ? ev.reasons_ar : ev.reasons_en)?.join(" · ") ||
                              "—"}
                          </div>
                          <div className="text-[11px] text-outline">
                            {locale === "ar"
                              ? ev.recommended_action_ar
                              : ev.recommended_action_en}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* CSV Near-Miss Operations Table */}
          <section className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3">
            <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              {l(
                "Uploaded Operations — Wire Stability & Near-Miss Audit",
                "العمليات المرفوعة — فحص استقرار السلك والإنذارات القريبة"
              )}
            </h2>
            {nearMissOps.length === 0 ? (
              <p className="text-xs text-outline py-3">
                {l(
                  "No operations with high-resolution wire stability summaries yet. Upload a new machine log or upgrade archived logs in Calibration.",
                  "لا توجد عمليات محدثة بإشارات استقرار السلك بعد. ارفع لوج ماكينة جديد أو قم بترقية اللوجات المؤرشفة من تبويب المعايرة."
                )}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-outline border-b border-outline-variant/50">
                      <th className="py-2 pe-3 text-start">{l("Operation", "العملية")}</th>
                      <th className="py-2 pe-3 text-start">{l("Wire / Stone", "السلك / الحجر")}</th>
                      <th className="py-2 pe-3 text-start">{l("Peak Risk", "أعلى خطورة")}</th>
                      <th className="py-2 pe-3 text-start">{l("Max Dancer", "أقصى دانسر")}</th>
                      <th className="py-2 pe-3 text-start">{l("Steady Torque", "أقصى عزم ثابت")}</th>
                      <th className="py-2 pe-3 text-start">{l("Tension Drift", "انحراف الشد")}</th>
                      <th className="py-2 text-start">{l("Near-Misses", "إنذارات قريبة")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30 font-mono">
                    {nearMissOps.map((op) => (
                      <tr key={op.operationId} className="hover:bg-surface-container/40">
                        <td className="py-2 pe-3">
                          <Link
                            href={`/dashboard/operations/${op.operationId}`}
                            className="text-secondary hover:underline font-bold"
                          >
                            OP #{op.operationId}
                          </Link>{" "}
                          <span className="text-outline">({op.machineCode})</span>
                        </td>
                        <td className="py-2 pe-3 font-sans">
                          {op.wireSerial || "—"} · {op.stoneName || "—"}
                        </td>
                        <td className="py-2 pe-3">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${riskBadgeClass(
                              op.peakRiskLevel
                            )}`}
                          >
                            {Math.round(op.peakRiskScore)} · {op.peakRiskLevel}
                          </span>
                        </td>
                        <td className="py-2 pe-3">
                          {op.maxDancerPeak !== null ? op.maxDancerPeak.toFixed(2) : "—"}
                        </td>
                        <td className="py-2 pe-3">
                          {op.steadyTorquePeakPct !== null
                            ? `${op.steadyTorquePeakPct.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="py-2 pe-3">
                          {op.maxTensionDriftN !== null
                            ? `±${op.maxTensionDriftN.toFixed(1)}N`
                            : "—"}
                        </td>
                        <td className="py-2">{op.nearMissCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Edge Agent Setup Quick Card */}
          <section className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">terminal</span>
              {l(
                "Saw PC Live Edge Agent — Quick Start & Simulation",
                "سكريبت البث المباشر على كمبيوتر الماكينة (Edge Agent)"
              )}
            </h3>
            <p className="text-xs text-outline">
              {l(
                "Run on the saw Windows PC (Node.js >= 18, zero npm packages) to stream new 5-second rows from the HMI's live pre-allocated CSV every 5 seconds:",
                "شغّل الأمر التالي على كمبيوتر الماكينة (Node.js 18+ بدون أي مكتبات خارجية) لبث السطور الجديدة من ملف اللوج كل 5 ثواني لحظياً:"
              )}
            </p>
            <pre
              dir="ltr"
              className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/50 text-[11px] font-mono overflow-x-auto text-on-surface"
            >
{`# Live Watch Mode (Saw PC):
node scripts/live-telemetry-agent.mjs --dir "C:\\SawLogs" --machine MWS-01 --url https://<your-domain>/api/telemetry/live --key <WIRECUT_LIVE_INGEST_KEY> --interval 5

# Simulation Mode (Test Alerts Now):
node scripts/live-telemetry-agent.mjs --simulate samples/log.CSV --machine MWS-01 --url http://localhost:3000/api/telemetry/live --key <WIRECUT_LIVE_INGEST_KEY> --speed 12`}
            </pre>
          </section>
        </div>
      )}

      {/* TAB 2: PRE-CUT RISK CHECKER */}
      {activeTab === "precut" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl bg-surface-container-low border border-outline-variant/60 p-5 space-y-4">
            <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              {l("Cut Parameters Before Starting", "بيانات القصة قبل بدء التشغيل")}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Diamond Wire Serial", "سيريال السلك الماسي")}
                </span>
                <select
                  value={selWire}
                  onChange={(e) => setSelWire(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface"
                >
                  <option value="">{l("— Select Wire —", "— اختر السلك —")}</option>
                  {wireOptions.map((w) => (
                    <option key={w.serial} value={w.serial}>
                      {w.serial} ({Math.round(w.lifeRemainingPct)}% · {w.priorBreaks}{" "}
                      {l("breaks", "انقطاع")})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Roller Groove Set", "طقم جروف الرولر")}
                </span>
                <select
                  value={selGrooveId}
                  onChange={(e) => setSelGrooveId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface"
                >
                  <option value="">{l("— Select Groove —", "— اختر الجروف —")}</option>
                  {grooveOptions.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.label} ({Math.round(g.useWearPct)}% · {g.wearStage})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Stone Type", "نوع الحجر")}
                </span>
                <select
                  value={selStone}
                  onChange={(e) => setSelStone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface"
                >
                  <option value="">{l("— Select Stone —", "— اختر الحجر —")}</option>
                  {stoneOptions.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                      {s.benchmarkFeedMmMin
                        ? ` (${l("safe feed", "نزول آمن")} ~${s.benchmarkFeedMmMin})`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Planned Feed Velocity (mm/min)", "سرعة النزول المخططة (مم/د)")}
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={plannedFeed}
                  onChange={(e) => setPlannedFeed(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant font-mono text-on-surface"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Planned Line Velocity (m/s)", "سرعة السلك المخططة (م/ث)")}
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="10"
                  max="35"
                  value={plannedLineVel}
                  onChange={(e) => setPlannedLineVel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant font-mono text-on-surface"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-on-surface-variant">
                  {l("Planned Tension (N)", "شد السلك المخطط (نيوتن)")}
                </span>
                <input
                  type="number"
                  step="5"
                  min="80"
                  max="300"
                  value={plannedTension}
                  onChange={(e) => setPlannedTension(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant font-mono text-on-surface"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl bg-surface-container-low border border-outline-variant/60 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                {l("Pre-Cut Wire Break Risk Verdict", "تقييم خطورة ما قبل القصة")}
              </h2>
              <span
                className={`px-3 py-1 rounded-full border font-mono text-xs font-extrabold ${riskBadgeClass(
                  preCutEval.riskLevel
                )}`}
              >
                {preCutEval.riskScore}/100 · {riskLabel(preCutEval.riskLevel)}
              </span>
            </div>

            <p className="text-xs font-semibold text-on-surface">
              {locale === "ar" ? preCutEval.advisoryAr : preCutEval.advisoryEn}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/50">
                <div className="text-[11px] text-outline">
                  {l("Recommended Safe Feed", "سرعة النزول الآمنة المقترحة")}
                </div>
                <div className="text-lg font-mono font-extrabold text-tertiary mt-0.5">
                  {preCutEval.recommendedFeedVelMmMin !== null
                    ? `${preCutEval.recommendedFeedVelMmMin.toFixed(2)} mm/min`
                    : "—"}
                </div>
              </div>
              <div className="rounded-xl bg-surface-container p-3 border border-outline-variant/50">
                <div className="text-[11px] text-outline">
                  {l("Recommended Safe Tension", "شد السلك الآمن المقترح")}
                </div>
                <div className="text-lg font-mono font-extrabold text-secondary mt-0.5">
                  {preCutEval.recommendedTensionN !== null
                    ? `${preCutEval.recommendedTensionN} N`
                    : "—"}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-outline">
                {l("Risk Drivers", "عوامل الخطورة")}
              </div>
              {(locale === "ar" ? preCutEval.factorsAr : preCutEval.factorsEn)
                .length === 0 ? (
                <p className="text-xs text-tertiary">
                  {l(
                    "No elevated wire, groove, or recipe risk factors detected.",
                    "لا توجد عوامل خطورة مرتفعة على السلك أو الجروف أو الوصفة."
                  )}
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-on-surface list-disc ps-5">
                  {(locale === "ar"
                    ? preCutEval.factorsAr
                    : preCutEval.factorsEn
                  ).map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRE-BREAK FORENSICS & CALIBRATION */}
      {activeTab === "calibration" && (
        <div className="space-y-5">
          {/* Summary & Upgrade Banner */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4">
              <div className="text-[11px] text-outline">
                {l("Confirmed Breaks Analyzed", "حالات الانقطاع المحلّلة")}
              </div>
              <div className="text-2xl font-mono font-extrabold text-on-surface mt-1">
                {calibration.totalBreakStopsAnalyzed}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4">
              <div className="text-[11px] text-outline">
                {l("High-Res 5s Break Logs", "لوجات عالية الدقة (5ث)")}
              </div>
              <div className="text-2xl font-mono font-extrabold text-tertiary mt-1">
                {calibration.highResBreakCount}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4">
              <div className="text-[11px] text-outline">
                {l("Legacy 1m Break Logs", "لوجات قديمة (1د)")}
              </div>
              <div className="text-2xl font-mono font-extrabold text-warning mt-1">
                {calibration.legacyBreakCount}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4">
              <div className="text-[11px] text-outline">
                {l("Calibration Confidence", "مستوى ثقة المعايرة")}
              </div>
              <div className="text-2xl font-mono font-extrabold uppercase text-secondary mt-1">
                {calibration.confidence}
              </div>
            </div>
          </div>

          {calibration.legacyBreakCount > 0 && (
            <div className="rounded-2xl bg-warning/10 border border-warning/40 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-on-surface max-w-2xl">
                <strong>
                  {l(
                    `${calibration.legacyBreakCount} historical break operation(s) use legacy 1-minute telemetry.`,
                    `يوجد ${calibration.legacyBreakCount} عملية انقطاع قديمة بتجميع دقيقة قديم (legacy_1m).`
                  )}
                </strong>{" "}
                {l(
                  "Dancer & Steady Torque calibration strictly excludes legacy buckets to avoid false thresholds. Upgrade archived raw CSVs to unlock full 5-second calibration.",
                  "تم استبعاد اللوجات القديمة تلقائياً من معايرة الدانسر والعزم لمنع حساب عتبات خاطئة. اضغط ترقية اللوجات لإعادة استخراج إشارات الـ 5 ثواني من الملفات المؤرشفة."
                )}
              </div>
              {isAdminOrSup && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleUpgradeArchived}
                  className="px-4 py-2 rounded-xl bg-warning text-black font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {isPending
                    ? l("Upgrading...", "جاري الترقية...")
                    : l("Upgrade Archived Logs", "ترقية اللوجات المؤرشفة")}
                </button>
              )}
            </div>
          )}

          {/* Calibration Table + 1-Click Apply */}
          <section className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                  {l(
                    "Calibrated Threshold Recommendations",
                    "العتبات الموصى بها بناءً على تاريخ الانقطاعات"
                  )}
                </h2>
                <p className="text-xs text-outline">
                  {l(
                    "Compares the 15-minute window before past wire breaks against healthy cutting baselines.",
                    "تقارن آخر 15 دقيقة قبل الانقطاعات السابقة بمستويات القطع الطبيعية السليمة."
                  )}
                </p>
              </div>

              {isAdminOrSup && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={calTargetScope}
                    onChange={(e) => setCalTargetScope(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-xs font-mono"
                  >
                    <option value="plant">
                      {l("Apply to: Plant Defaults", "تطبيق على: إعدادات المصنع")}
                    </option>
                    {machines.map((m) => (
                      <option key={m.code} value={m.code}>
                        {l(`Apply to Machine: ${m.code}`, `تطبيق على ماكينة: ${m.code}`)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleApplyCalibration}
                    className="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-bold text-xs cursor-pointer disabled:opacity-60"
                  >
                    {isPending
                      ? l("Applying...", "جاري التطبيق...")
                      : l("Apply Calibrated Thresholds", "تطبيق العتبات المعايرة")}
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-outline border-b border-outline-variant/50">
                    <th className="py-2 pe-3 text-start">{l("Signal", "الإشارة")}</th>
                    <th className="py-2 pe-3 text-start">{l("Healthy p95", "سليم p95")}</th>
                    <th className="py-2 pe-3 text-start">{l("Pre-Break p50 / p75", "قبل الانقطاع p50 / p75")}</th>
                    <th className="py-2 pe-3 text-start">{l("Current Warn / Crit", "الحالي تحذير / حرج")}</th>
                    <th className="py-2 pe-3 text-start">{l("Recommended Warn / Crit", "الموصى به تحذير / حرج")}</th>
                    <th className="py-2 text-start">{l("Status", "الحالة")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30 font-mono">
                  {calibration.channels.map((ch) => (
                    <tr key={ch.key}>
                      <td className="py-2.5 pe-3 font-sans font-semibold text-on-surface">
                        {locale === "ar" ? ch.labelAr : ch.labelEn}{" "}
                        <span className="text-outline font-mono">({ch.unit})</span>
                      </td>
                      <td className="py-2.5 pe-3">
                        {ch.healthyP95 !== null ? ch.healthyP95 : "—"}
                      </td>
                      <td className="py-2.5 pe-3">
                        {ch.preBreakP50 !== null
                          ? `${ch.preBreakP50} / ${ch.preBreakP75 ?? "—"}`
                          : "—"}
                      </td>
                      <td className="py-2.5 pe-3 text-outline">
                        {ch.currentWarn} / {ch.currentCrit}
                      </td>
                      <td className="py-2.5 pe-3 font-bold text-secondary">
                        {ch.recommendedWarn} / {ch.recommendedCrit}
                      </td>
                      <td className="py-2.5 font-sans">
                        {ch.calibrated ? (
                          <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary text-[10px] font-bold">
                            {l(`Calibrated (${ch.sampleCount})`, `معاير (${ch.sampleCount})`)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-outline text-[10px] font-bold">
                            {l("Default (need 5s data)", "افتراضي (يحتاج بيانات 5ث)")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Historical Pre-Break Forensic Cases */}
          <section className="rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3">
            <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
              {l(
                "15-Minute Pre-Break Forensic Cases",
                "تحليل آخر 15 دقيقة قبل كل انقطاع سلك سابق"
              )}
            </h2>
            {calibration.forensicCases.length === 0 ? (
              <p className="text-xs text-outline py-3">
                {l(
                  "No operations found with both confirmed Wire Break stops and uploaded telemetry.",
                  "لا توجد عمليات مسجل بها توقف (قطع سلك) مع لوج قياسات مرفوع حتى الآن."
                )}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="text-outline border-b border-outline-variant/50 font-sans">
                      <th className="py-2 pe-3 text-start">{l("Operation", "العملية")}</th>
                      <th className="py-2 pe-3 text-start">{l("Break Time & Depth", "وقت الانقطاع والعمق")}</th>
                      <th className="py-2 pe-3 text-start">{l("Resolution", "الدقة")}</th>
                      <th className="py-2 pe-3 text-start">{l("Dancer Peak", "الدانسر")}</th>
                      <th className="py-2 pe-3 text-start">{l("Steady Torque", "العزم الثابت")}</th>
                      <th className="py-2 pe-3 text-start">{l("Tension Drift", "انحراف الشد")}</th>
                      <th className="py-2 text-start">{l("Torque Spread", "تفاوت المواتير")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30">
                    {calibration.forensicCases.map((fc, idx) => (
                      <tr key={`${fc.operationId}-${idx}`}>
                        <td className="py-2 pe-3">
                          <Link
                            href={`/dashboard/operations/${fc.operationId}`}
                            className="text-secondary hover:underline font-bold"
                          >
                            OP #{fc.operationId}
                          </Link>{" "}
                          <span className="text-outline font-sans">
                            ({fc.stoneName || fc.machineCode})
                          </span>
                        </td>
                        <td className="py-2 pe-3">
                          {fc.stoppedAt}
                          {fc.depthMm !== null ? ` · ${Math.round(fc.depthMm)}mm` : ""}
                        </td>
                        <td className="py-2 pe-3 text-[10px]">
                          {fc.resolution === "high_res_5s" ? "5s HIGH-RES" : "LEGACY 1m"}
                        </td>
                        <td className="py-2 pe-3">
                          {fc.dancerPeak !== null ? fc.dancerPeak.toFixed(2) : "—"}
                        </td>
                        <td className="py-2 pe-3">
                          {fc.steadyTorqueAvgPct !== null
                            ? `${fc.steadyTorqueAvgPct.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="py-2 pe-3">
                          {fc.tensionDriftN !== null
                            ? `±${fc.tensionDriftN.toFixed(1)}N`
                            : "—"}
                        </td>
                        <td className="py-2">
                          {fc.torqueImbalancePct !== null
                            ? `${fc.torqueImbalancePct.toFixed(1)}%`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
