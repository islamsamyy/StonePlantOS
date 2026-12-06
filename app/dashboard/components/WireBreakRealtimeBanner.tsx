"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLocale } from "@/app/components/LocaleProvider";
import type { UserRole } from "@/lib/auth";
import {
  acknowledgeAndonCallAction,
  resolveAndonCallAction,
} from "@/app/dashboard/lean/actions";

interface LiveWireAndonCall {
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

const SOUND_KEY = "wirecut:wbg-sound-armed-v1";

let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playIndustrialAlarmChime() {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 3 repeating two-tone industrial alert pulses (880Hz -> 660Hz)
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.45;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, start);
      osc.frequency.setValueAtTime(660, start + 0.18);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    }
  } catch {
    // Ignore browser autoplay restrictions until user interacts
  }
}

function sendBrowserAlertNotification(call: LiveWireAndonCall, isAr: boolean) {
  try {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }
    const title = isAr
      ? `🚨 أوقف الماكينة ${call.machine_code} — خطر انقطاع سلك!`
      : `🚨 STOP SAW ${call.machine_code} — WIRE BREAK RISK!`;
    const body =
      call.notes ||
      (isAr
        ? "تم رصد إجهاد خطير على السلك — أوقف الماكينة فوراً."
        : "Sustained wire instability detected — stop saw immediately.");
    new Notification(title, {
      body,
      icon: "/icons/icon-192.png",
      tag: `wire-guard-andon-${call.id}`,
      requireInteraction: true,
    });
  } catch {
    // Ignore Notification API failures
  }
}

export default function WireBreakRealtimeBanner({
  userRole,
}: {
  userRole: UserRole;
}) {
  const router = useRouter();
  const { locale, l } = useLocale();
  const [calls, setCalls] = useState<LiveWireAndonCall[]>([]);
  const [soundArmed, setSoundArmed] = useState<boolean>(true);
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [isPending, startTransition] = useTransition();
  const alertedIdsRef = useRef<Set<number>>(new Set());
  const soundArmedRef = useRef<boolean>(soundArmed);
  const localeRef = useRef<string>(locale);

  useEffect(() => {
    soundArmedRef.current = soundArmed;
  }, [soundArmed]);

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  // Unlock Web Audio context on first user gesture anywhere in the app so unattended
  // screens/Wallboards ring immediately when a Realtime STOP alert fires.
  useEffect(() => {
    const unlock = () => {
      getOrCreateAudioContext();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SOUND_KEY) {
        setSoundArmed(e.newValue !== "false");
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const canAct =
    userRole === "admin" ||
    userRole === "supervisor" ||
    userRole === "operator";

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SOUND_KEY);
      if (saved === "false") {
        queueMicrotask(() => setSoundArmed(false));
      }
      if ("Notification" in window) {
        queueMicrotask(() => setNotifPermission(Notification.permission));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchActiveCalls = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("andon_calls")
        .select(
          "id, machine_code, operation_id, call_type, severity, status, notes, raised_by, created_at"
        )
        .in("call_type", ["wire_break_risk", "wire_break"])
        .in("status", ["open", "acknowledged"])
        .order("created_at", { ascending: false })
        .limit(5);
      if (!error && data) {
        setCalls(data as LiveWireAndonCall[]);
        for (const c of data) {
          alertedIdsRef.current.add(c.id);
        }
      }
    } catch {
      // Graceful fallback when offline or migration not applied
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchActiveCalls();
    });

    let active = true;
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;

    try {
      channel = supabase
        .channel("wire-break-guard-global")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "andon_calls" },
          (payload) => {
            if (!active) return;
            const rec = (payload.new || payload.old) as
              | LiveWireAndonCall
              | undefined;
            if (
              rec &&
              rec.call_type !== "wire_break_risk" &&
              rec.call_type !== "wire_break"
            ) {
              return;
            }
            if (
              payload.eventType === "INSERT" &&
              rec &&
              rec.status === "open" &&
              !alertedIdsRef.current.has(rec.id)
            ) {
              alertedIdsRef.current.add(rec.id);
              if (soundArmedRef.current) {
                playIndustrialAlarmChime();
              }
              sendBrowserAlertNotification(rec, localeRef.current === "ar");
            }
            void fetchActiveCalls();
          }
        )
        .subscribe();
    } catch {
      // Ignore Realtime errors in offline mode
    }

    return () => {
      active = false;
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [fetchActiveCalls]);

  const toggleSound = () => {
    const next = !soundArmed;
    setSoundArmed(next);
    try {
      window.localStorage.setItem(SOUND_KEY, String(next));
    } catch {
      // Ignore
    }
    if (next) {
      playIndustrialAlarmChime();
    }
  };

  const enableBrowserNotifications = async () => {
    try {
      if (!("Notification" in window)) return;
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch {
      // Ignore
    }
  };

  const handleAck = (id: number) => {
    startTransition(async () => {
      await acknowledgeAndonCallAction(id);
      await fetchActiveCalls();
      router.refresh();
    });
  };

  const handleResolve = (id: number) => {
    startTransition(async () => {
      await resolveAndonCallAction(
        id,
        locale === "ar"
          ? "تم الفحص وإيقاف الخطر من شريط الحماية"
          : "Inspected & cleared from Wire Break Guard banner"
      );
      await fetchActiveCalls();
      router.refresh();
    });
  };

  if (calls.length === 0) return null;

  const primary = calls[0];
  const isOpen = primary.status === "open";
  const isRisk = primary.call_type === "wire_break_risk";

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`w-full border-b-2 px-4 py-3 text-white shadow-lg ${
        isOpen
          ? "bg-red-700 border-red-400 animate-pulse"
          : "bg-amber-700 border-amber-400"
      }`}
    >
      <div className="max-w-[1720px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <span className="material-symbols-outlined text-[26px] shrink-0 text-white">
            {isRisk ? "gpp_maybe" : "content_cut"}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-black/30 font-mono text-[11px] font-bold tracking-wider uppercase">
                {primary.machine_code}
                {primary.operation_id ? ` · OP #${primary.operation_id}` : ""}
              </span>
              <span className="font-bold text-sm sm:text-base tracking-wide">
                {isRisk
                  ? l(
                      "STOP SAW IMMEDIATELY — WIRE BREAK RISK DETECTED",
                      "أوقف الماكينة فوراً — خطر انقطاع سلك وشيك"
                    )
                  : l(
                      "EMERGENCY ANDON — WIRE BREAK REPORTED",
                      "نداء طوارئ أندون — انقطاع سلك"
                    )}
              </span>
              {calls.length > 1 && (
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold">
                  +{calls.length - 1} {l("more", "أخرى")}
                </span>
              )}
            </div>
            {primary.notes && (
              <p className="text-xs sm:text-sm text-white/95 mt-0.5 break-words">
                {primary.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={l("Toggle alarm sound", "تشغيل/كتم صوت الإنذار")}
            className="px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              {soundArmed ? "volume_up" : "volume_off"}
            </span>
            <span className="hidden sm:inline">
              {soundArmed ? l("Sound On", "الصوت مفعّل") : l("Muted", "صامت")}
            </span>
          </button>

          {notifPermission === "default" && (
            <button
              type="button"
              onClick={enableBrowserNotifications}
              className="px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">
                notifications_active
              </span>
              <span className="hidden md:inline">
                {l("Enable Push", "تفعيل الإشعارات")}
              </span>
            </button>
          )}

          <Link
            href="/dashboard/wire-guard"
            className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">
              shield
            </span>
            {l("Wire Guard", "حماية السلك")}
          </Link>

          {canAct && isOpen && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleAck(primary.id)}
              className="px-3 py-1.5 rounded-lg bg-white text-red-800 hover:bg-red-50 text-xs font-extrabold uppercase tracking-wide cursor-pointer disabled:opacity-60"
            >
              {l("Acknowledge", "تم الاستلام")}
            </button>
          )}

          {canAct && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleResolve(primary.id)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold uppercase tracking-wide cursor-pointer disabled:opacity-60"
            >
              {l("Clear / Resolved", "تم المعالجة")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
