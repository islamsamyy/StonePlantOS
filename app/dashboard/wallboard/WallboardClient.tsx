"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RagStatus } from "@/lib/analytics/targets";
import type { SmartAlert } from "@/lib/alert-center";
import { getAndonPreset } from "@/lib/lean";
import { createClient } from "@/lib/supabase/client";
import { useLocale } from "@/app/components/LocaleProvider";
import { readLocalStorage, writeLocalStorage } from "@/lib/storage";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";

export interface WallboardAndonCall {
  id: number;
  machine_code: string;
  operation_id: number | null;
  call_type: string;
  severity: string;
  status: string;
  notes: string | null;
  raised_by: string | null;
  created_at: string;
}

export interface WallboardKpiTile {
  id: string;
  labelEn: string;
  labelAr: string;
  value: string;
  targetTextEn: string;
  targetTextAr: string;
  subEn: string;
  subAr: string;
  status: RagStatus;
  progressPct?: number | null;
}

export interface WallboardSawCard {
  machineCode: string;
  machineName: string;
  activeOpId: number | null;
  status: string;
  stoneNames: string | null;
  wireSerial: string | null;
  lastSpeedM2H: number | null;
  areaTodayM2: number;
}

export default function WallboardClient({
  companyName,
  plantName,
  logoUrl,
  tiles,
  saws,
  alerts,
  activeAndonCalls = [],
  soonestServiceDays,
  soonestMotor,
  wireRunwayDays,
  generatedAtIso,
}: {
  companyName: string;
  plantName: string;
  logoUrl: string;
  tiles: WallboardKpiTile[];
  saws: WallboardSawCard[];
  alerts: SmartAlert[];
  activeAndonCalls?: WallboardAndonCall[];
  soonestServiceDays: number | null;
  soonestMotor: string | null;
  wireRunwayDays: number | null;
  generatedAtIso: string;
}) {
  const router = useRouter();
  const { l } = useLocale();
  const [refreshSec, setRefreshSec] = useState<number>(60);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [alarmSoundArmed, setAlarmSoundArmed] = useState<boolean>(true);
  const [clock, setClock] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const saved = readLocalStorage("wirecut:wbg-sound-armed-v1");
    if (saved === "false") {
      queueMicrotask(() => setAlarmSoundArmed(false));
    }
  }, []);

  const toggleWallboardSound = () => {
    const next = !alarmSoundArmed;
    setAlarmSoundArmed(next);
    writeLocalStorage("wirecut:wbg-sound-armed-v1", String(next));
    try {
      if (next) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.14);
          setTimeout(() => ctx.close().catch(() => {}), 300);
        }
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      setNowMs(d.getTime());
      setClock(
        d.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (refreshSec <= 0) return;
    const t = setInterval(() => {
      router.refresh();
    }, refreshSec * 1000);
    return () => clearInterval(t);
  }, [refreshSec, router]);

  // Sub-2-second Supabase Realtime push for shop-floor Andon & Wire Break Guard stop alerts
  useEffect(() => {
    let active = true;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel("wallboard-andon-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "andon_calls" },
          () => {
            if (active) router.refresh();
          }
        )
        .subscribe();
    } catch {
      // Fallback to timer polling when offline
    }
    return () => {
      active = false;
      if (channel) {
        try {
          createClient().removeChannel(channel);
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [router]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const borderForRag = (rag: RagStatus) => {
    switch (rag) {
      case "green":
        return "border-emerald-500/50 bg-emerald-950/20";
      case "amber":
        return "border-amber-500/55 bg-amber-950/20";
      case "red":
        return "border-rose-500/60 bg-rose-950/25";
      default:
        return "border-neutral-800 bg-neutral-950";
    }
  };

  const dotForRag = (rag: RagStatus) => {
    switch (rag) {
      case "green":
        return "bg-emerald-400";
      case "amber":
        return "bg-amber-400";
      case "red":
        return "bg-rose-500 animate-pulse";
      default:
        return "bg-neutral-500";
    }
  };

  return (
    <div className="min-h-screen bg-[#050608] text-neutral-100 p-4 lg:p-6 flex flex-col justify-between gap-5 select-none">
      {/* Top Wallboard Bar */}
      <header className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-neutral-800/80">
        <div className="flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl || "/stoneplant-logo.png"}
            alt={companyName}
            className="h-10 w-auto object-contain rounded bg-white/95 p-1"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg lg:text-2xl font-bold tracking-tight text-white">
                {companyName} — {plantName}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-mono font-bold uppercase">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {l("LIVE TV WALLBOARD", "الشاشة التنفيذية المباشرة")}
              </span>
            </div>
            <p className="text-xs font-mono text-neutral-400">
              {l("Last sync:", "آخر تحديث:")} {generatedAtIso.replace("T", " ").slice(0, 19)} UTC
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="px-3.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 font-mono text-lg font-bold text-white tabular-nums" dir="ltr">
            {clock || "--:--:--"}
          </div>

          <select
            aria-label={l("Auto refresh interval", "فترة التحديث التلقائي")}
            value={refreshSec}
            onChange={(e) => setRefreshSec(Number(e.target.value))}
            className="px-2.5 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-mono text-neutral-200"
          >
            <option value={30}>{l("Refresh: 30s", "تحديث: 30 ث")}</option>
            <option value={60}>{l("Refresh: 60s", "تحديث: 60 ث")}</option>
            <option value={300}>{l("Refresh: 5m", "تحديث: 5 د")}</option>
            <option value={0}>{l("Refresh: Paused", "التحديث: متوقف")}</option>
          </select>

          <LanguageSwitcher />

          <button
            type="button"
            onClick={toggleWallboardSound}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              alarmSoundArmed
                ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/60"
                : "bg-neutral-900 border-neutral-700 text-neutral-400 hover:bg-neutral-800"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">
              {alarmSoundArmed ? "volume_up" : "volume_off"}
            </span>
            <span className="hidden sm:inline">
              {alarmSoundArmed
                ? l("Alarm Armed", "صوت الإنذار مفعّل")
                : l("Alarm Muted", "الإنذار صامت")}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isFullscreen ? "fullscreen_exit" : "fullscreen"}
            </span>
            <span className="hidden sm:inline">
              {isFullscreen ? l("Exit Fullscreen", "خروج من ملء الشاشة") : l("Fullscreen", "ملء الشاشة")}
            </span>
          </button>

          <Link
            href="/dashboard/kpi-scorecard"
            className="px-3 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] rtl:rotate-180">arrow_back</span>
            {l("Exit TV", "رجوع")}
          </Link>
        </div>
      </header>

      {/* LIVE SHOP-FLOOR ANDON ALERT BANNER */}
      {activeAndonCalls.length > 0 && (
        <section
          aria-live="assertive"
          className="rounded-2xl border-2 border-rose-500 bg-rose-950/75 px-4 py-3.5 shadow-lg shadow-rose-950/60 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-full bg-rose-500 animate-ping" />
              <span className="material-symbols-outlined text-rose-400 text-[22px]">
                campaign
              </span>
              <span className="text-sm lg:text-base font-extrabold uppercase tracking-wider text-white">
                {l(
                  `LIVE ANDON ESCALATION — ${activeAndonCalls.length} ACTIVE CALL(S)`,
                  `نداء أندون مباشر — ${activeAndonCalls.length} استدعاء نشط بصالة الإنتاج`
                )}
              </span>
            </div>
            <Link
              href="/dashboard/lean?tab=andon"
              className="px-3 py-1.5 rounded-lg bg-white text-rose-950 hover:bg-rose-100 text-xs font-extrabold inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">open_in_new</span>
              {l("Respond in Lean Hub", "الاستجابة في مركز Lean")}
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {activeAndonCalls.slice(0, 6).map((call) => {
              const preset = getAndonPreset(call.call_type);
              const normalizedTs = call.created_at.includes("T")
                ? call.created_at
                : call.created_at.replace(" ", "T");
              const createdMs = Date.parse(
                normalizedTs.endsWith("Z") ? normalizedTs : `${normalizedTs}Z`
              );
              const elapsedMin = Number.isFinite(createdMs)
                ? Math.max(0, Math.round((nowMs - createdMs) / 60000))
                : 0;
              return (
                <div
                  key={call.id}
                  className="rounded-xl bg-black/50 border border-rose-400/50 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-rose-400 text-[20px] shrink-0">
                      {preset?.icon ?? "warning"}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-extrabold px-1.5 py-0.5 rounded bg-rose-500 text-white">
                          {call.machine_code}
                        </span>
                        <span className="text-xs font-bold text-white truncate">
                          {preset ? l(preset.labelEn, preset.labelAr) : call.call_type}
                        </span>
                      </div>
                      {call.notes && (
                        <p className="text-[11px] text-rose-100/80 truncate mt-0.5">
                          {call.notes}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-end shrink-0 font-mono">
                    <span
                      className={`block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        call.status === "open"
                          ? "bg-rose-500 text-white"
                          : "bg-amber-400 text-black"
                      }`}
                    >
                      {call.status === "open" ? l("OPEN", "مفتوح") : l("ACK", "مستلم")}
                    </span>
                    <span className="text-xs font-bold text-rose-200 tabular-nums" dir="ltr">
                      {elapsedMin}m
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6 Giant Executive RAG KPI Tiles */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 flex-1">
        {tiles.map((tile) => (
          <div
            key={tile.id}
            className={`rounded-2xl p-5 lg:p-6 border-2 flex flex-col justify-between gap-3 ${borderForRag(
              tile.status
            )}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs lg:text-sm font-bold uppercase tracking-wider text-neutral-300">
                {l(tile.labelEn, tile.labelAr)}
              </span>
              <span className={`w-3 h-3 rounded-full ${dotForRag(tile.status)}`} />
            </div>

            <div className="font-mono text-4xl lg:text-6xl font-extrabold tracking-tight text-white tabular-nums" dir="ltr">
              {tile.value}
            </div>

            {tile.progressPct !== null && tile.progressPct !== undefined && (
              <div className="w-full h-2.5 rounded-full bg-neutral-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    tile.status === "green"
                      ? "bg-emerald-400"
                      : tile.status === "amber"
                        ? "bg-amber-400"
                        : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, tile.progressPct))}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs lg:text-sm font-mono text-neutral-400 pt-2 border-t border-white/10">
              <span>{l(tile.subEn, tile.subAr)}</span>
              <span className="text-neutral-200 font-semibold">
                {l(tile.targetTextEn, tile.targetTextAr)}
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Bottom Row: Active Saws + Predictive Outlook + Alert Ticker */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Saws & Predictive (7 cols) */}
        <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-3 gap-3">
          {saws.slice(0, 2).map((saw) => (
            <div
              key={saw.machineCode}
              className="rounded-xl p-4 bg-neutral-950 border border-neutral-800 flex flex-col justify-between gap-2 font-mono"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{saw.machineCode}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    saw.status === "in_progress"
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "bg-neutral-800 text-neutral-400"
                  }`}
                >
                  {saw.status === "in_progress" ? l("CUTTING", "يعمل") : l("IDLE", "متوقف")}
                </span>
              </div>
              <div className="text-xs font-sans text-neutral-300 truncate">
                {saw.stoneNames || saw.machineName}
              </div>
              <div className="text-[11px] text-neutral-400 flex justify-between pt-1 border-t border-neutral-800">
                <span>{saw.activeOpId ? `OP #${saw.activeOpId}` : l("Standby", "استعداد")}</span>
                <span className="text-sky-400 font-bold">
                  {saw.lastSpeedM2H !== null ? `${saw.lastSpeedM2H.toFixed(1)} m²/h` : "—"}
                </span>
              </div>
            </div>
          ))}

          {/* Predictive Watchdog Card */}
          <div className="rounded-xl p-4 bg-neutral-950 border border-neutral-800 flex flex-col justify-between gap-2 font-mono">
            <span className="text-[11px] font-sans uppercase font-bold text-neutral-400">
              {l("Predictive Watchdog", "المراقبة التنبؤية")}
            </span>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-400">{l("Next Motor Service:", "صيانة المحرك القادمة:")}</span>
                <strong className={soonestServiceDays !== null && soonestServiceDays <= 14 ? "text-rose-400" : "text-emerald-400"}>
                  {soonestServiceDays !== null ? `${soonestServiceDays}d` : l("Stable", "مستقر")}
                </strong>
              </div>
              {soonestMotor && (
                <div className="text-[10px] text-neutral-500 truncate">{soonestMotor}</div>
              )}
              <div className="flex justify-between pt-1 border-t border-neutral-800">
                <span className="text-neutral-400">{l("Wire Stock Runway:", "تغطية مخزون السلك:")}</span>
                <strong className={wireRunwayDays !== null && wireRunwayDays <= 14 ? "text-amber-400" : "text-sky-400"}>
                  {wireRunwayDays !== null ? `${wireRunwayDays}d` : l("Not Available", "غير متاح")}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Live Alerts Feed (5 cols) */}
        <div className="xl:col-span-5 rounded-xl p-4 bg-neutral-950 border border-neutral-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-amber-400 text-[16px]">
                notifications_active
              </span>
              {l("Live Plant Alerts & Anomalies", "تنبيهات المصنع والشذوذ المباشر")}
            </span>
            <span className="font-mono text-xs text-neutral-400">
              {alerts.length} {l("active", "نشط")}
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="py-3 text-xs text-emerald-400 font-mono">
              ✓ {l("All monitored parameters nominal.", "جميع مؤشرات التشغيل طبيعية.")}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-28 overflow-y-auto pe-1">
              {alerts.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-900/90 border border-neutral-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        a.severity === "critical" ? "bg-rose-500" : "bg-amber-400"
                      }`}
                    />
                    <span className="font-semibold text-white truncate">{a.title}</span>
                  </div>
                  {a.badge && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 shrink-0">
                      {a.badge}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
