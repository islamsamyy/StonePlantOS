"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RemoveBatchButton({
  batchId,
  filename,
}: {
  batchId: string;
  filename: string;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);

  async function handleRemove() {
    if (!window.confirm(`Remove "${filename}" from upload batches and raw storage?`)) {
      return;
    }
    setRemoving(true);
    try {
      const res = await fetch(`/api/ingest/delete?batchId=${encodeURIComponent(batchId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? "Failed to remove batch.");
        return;
      }
      router.refresh();
    } finally {
      setRemoving(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleRemove}
      disabled={removing}
      className="text-error hover:underline text-[11px] font-bold disabled:opacity-50 cursor-pointer"
    >
      {removing ? "Removing..." : "Remove"}
    </button>
  );
}
