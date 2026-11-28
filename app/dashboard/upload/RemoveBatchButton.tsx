"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";

export function RemoveBatchButton({
  batchId,
  filename,
}: {
  batchId: string;
  filename: string;
}) {
  const router = useRouter();
  const { l } = useLocale();
  const [removing, setRemoving] = useState(false);

  async function handleRemove() {
    if (
      !window.confirm(
        l(
          `Remove "${filename}" from upload batches and raw storage?`,
          `هل تريد حذف "${filename}" من دفعات الرفع والتخزين الخام؟`
        )
      )
    ) {
      return;
    }
    setRemoving(true);
    try {
      const res = await fetch(`/api/ingest/delete?batchId=${encodeURIComponent(batchId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? l("Failed to remove batch.", "فشل حذف الدفعة."));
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
      {removing ? l("Removing...", "جارٍ الحذف...") : l("Remove", "حذف")}
    </button>
  );
}
