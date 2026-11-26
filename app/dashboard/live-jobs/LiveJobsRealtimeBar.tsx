"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";

export default function LiveJobsRealtimeBar() {
  const router = useRouter();
  const { config } = usePlatformConfig();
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
            ? "PAUSED"
            : realtimeConnected
            ? "REALTIME STREAM"
            : `AUTO-REFRESH (${pollSec}s)`}
        </span>
        <span className="text-outline text-[11px]">
          Last sync: <strong className="text-on-surface">{lastSyncIso}</strong>
          {!paused && (
            <>
              {" "}
              · Next poll in{" "}
              <strong className="text-secondary">{secondsLeft}s</strong>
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
          {paused ? "Resume Live" : "Pause"}
        </button>
        <button
          type="button"
          onClick={handleManualRefresh}
          className="px-2.5 py-1 rounded-lg bg-secondary text-on-secondary text-[11px] font-bold uppercase inline-flex items-center gap-1 hover:bg-secondary-fixed cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]">refresh</span>
          Refresh Now
        </button>
      </div>
    </div>
  );
}
