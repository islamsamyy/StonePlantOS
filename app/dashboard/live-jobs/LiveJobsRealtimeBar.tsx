"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { useLocale } from "@/app/components/LocaleProvider";

export default function LiveJobsRealtimeBar() {
  const router = useRouter();
  const { config } = usePlatformConfig();
  const { l } = useLocale();
  const pollSec = Math.max(5, config.erp_config.live_poll_interval_sec || 30);

  const [paused, setPaused] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(pollSec);
  const [lastSyncIso, setLastSyncIso] = useState<string>(() =>
    new Date().toTimeString().slice(0, 8)
  );

  // Supabase Realtime subscription on operations & telemetry
  useEffect(() => {
    if (paused) return;
    let active = true;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel("live-jobs-stream")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "operations" },
          () => {
            if (!active) return;
            setLastSyncIso(new Date().toTimeString().slice(0, 8));
            router.refresh();
          }
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "telemetry" },
          () => {
            if (!active) return;
            setLastSyncIso(new Date().toTimeString().slice(0, 8));
            router.refresh();
          }
        )
        .subscribe((status) => {
          if (active) {
            setRealtimeConnected(status === "SUBSCRIBED");
          }
        });
    } catch {
      // Fallback to timer polling if Realtime socket is unavailable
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
  }, [paused, router]);

  // Configurable countdown polling timer
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setLastSyncIso(new Date().toTimeString().slice(0, 8));
          router.refresh();
          return pollSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, pollSec, router]);

  const handleManualRefresh = () => {
    setLastSyncIso(new Date().toTimeString().slice(0, 8));
    setSecondsLeft(pollSec);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-surface-container border border-outline-variant/60 font-mono text-xs">
      <div className="flex items-center gap-2.5 flex-wrap">
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
            paused
              ? "bg-surface-container-high text-outline"
              : realtimeConnected
              ? "bg-tertiary/15 text-tertiary"
              : "bg-secondary/15 text-secondary"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              paused
                ? "bg-outline"
                : realtimeConnected
                ? "bg-tertiary animate-pulse"
                : "bg-secondary animate-pulse"
            }`}
          />
          {paused
            ? l("PAUSED", "متوقف مؤقتاً")
            : realtimeConnected
              ? l("REALTIME STREAM", "بث لحظي مباشر")
              : l(`AUTO-REFRESH (${pollSec}s)`, `تحديث تلقائي (${pollSec}s)`)}
        </span>
        <span className="text-outline text-[11px]">
          {l("Last sync:", "آخر مزامنة:")}{" "}
          <strong className="text-on-surface" dir="ltr">{lastSyncIso}</strong>
          {!paused && (
            <>
              {" "}
              · {l("Next poll in", "التحديث التالي خلال")}{" "}
              <strong className="text-secondary" dir="ltr">{secondsLeft}s</strong>
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-[11px] text-on-surface cursor-pointer"
        >
          {paused ? l("Resume Live", "استئناف البث") : l("Pause", "إيقاف مؤقت")}
        </button>
        <button
          type="button"
          onClick={handleManualRefresh}
          className="px-2.5 py-1 rounded-lg bg-secondary text-on-secondary text-[11px] font-bold uppercase inline-flex items-center gap-1 hover:bg-secondary-fixed cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]">refresh</span>
          {l("Refresh Now", "تحديث الآن")}
        </button>
      </div>
    </div>
  );
}
