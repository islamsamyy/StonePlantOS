"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { useToast } from "@/app/components/ToastProvider";
import { translateDowntimeCategory } from "@/lib/i18n";
import {
  enqueueOfflineMutation,
  isBrowserOffline,
  isLikelyNetworkError,
} from "@/lib/offline-queue";
import { saveDowntimeReasonResultAction } from "./actions";

export default function DowntimeReasonForm({
  operationId,
  defaultCategory,
  defaultReason,
  categories,
}: {
  operationId: number;
  defaultCategory: string;
  defaultReason: string;
  categories: string[];
}) {
  const { locale, l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();

  const [category, setCategory] = useState(defaultCategory);
  const [reason, setReason] = useState(defaultReason);
  const [queuedLocally, setQueuedLocally] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function queueOffline() {
    await enqueueOfflineMutation({
      type: "downtime_reason",
      summary: `Downtime OP #${operationId} · ${category}`,
      payload: {
        operationId,
        category,
        reason: reason.trim() || undefined,
      },
    });
    setQueuedLocally(true);
    pushToast(
      l(
        `Saved offline for OP #${operationId} — will sync automatically when Wi-Fi returns.`,
        `تم الحفظ أوفلاين للعملية #${operationId} — سيتم الرفع تلقائياً فور عودة الشبكة.`
      ),
      "info"
    );
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      if (isBrowserOffline()) {
        await queueOffline();
        return;
      }

      const fd = new FormData();
      fd.set("operationId", String(operationId));
      fd.set("category", category);
      fd.set("reason", reason);

      try {
        const res = await saveDowntimeReasonResultAction(fd);
        pushToast(res.message, res.ok ? "success" : "error");
        if (res.ok) {
          setQueuedLocally(false);
          router.refresh();
        }
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await queueOffline();
        } else {
          pushToast(
            err instanceof Error
              ? err.message
              : l("Failed to save downtime reason.", "فشل حفظ سبب التوقف."),
            "error"
          );
        }
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-center gap-1.5"
    >
      <select
        name="category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface"
      >
        {categories.map((c) => (
          <option key={c} value={c}>
            {translateDowntimeCategory(c, locale)}
          </option>
        ))}
      </select>
      <input
        type="text"
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={l("Add operator note...", "أضف ملاحظة المشغل...")}
        className="flex-1 min-w-[160px] bg-surface-container border border-outline-variant rounded px-2 py-1 text-[11px] text-on-surface font-sans"
      />
      <button
        type="submit"
        disabled={isPending}
        className="px-2.5 py-1 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase hover:bg-secondary-fixed transition-colors cursor-pointer disabled:opacity-50"
      >
        {isPending
          ? "..."
          : queuedLocally
            ? l("Queued", "محفوظ أوفلاين")
            : l("Save", "حفظ")}
      </button>
    </form>
  );
}
