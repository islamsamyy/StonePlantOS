"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface ReimportButtonProps {
  batchId: string;
  kind: string | null;
}

export default function ReimportButton({ batchId, kind }: ReimportButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleReimport = async () => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ingest/reimport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId,
          cuttingDate: kind === "machine_log" ? "2026-03-04" : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg(json.error ?? "Re-import failed");
      } else {
        setMsg("Re-imported OK");
        router.refresh();
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleReimport}
        disabled={loading}
        className="px-2 py-0.5 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-[10px] font-bold uppercase transition-colors disabled:opacity-50"
      >
        {loading ? "Running..." : "Re-Run"}
      </button>
      {msg && <span className="text-[10px] text-tertiary">{msg}</span>}
    </div>
  );
}

