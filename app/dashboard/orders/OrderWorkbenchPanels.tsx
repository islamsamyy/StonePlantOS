"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import type { ActionResult } from "@/lib/platform-config";
import {
  addOrderLineAction,
  deleteOrderLineAction,
  updateOrderStatusAction,
} from "./actions";

function useOrderToast(
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>
) {
  const { pushToast } = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, null);
  const lastRef = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || state === lastRef.current) return;
    lastRef.current = state;
    pushToast(state.message, state.ok ? "success" : "error");
    if (state.ok) router.refresh();
  }, [state, pushToast, router]);

  return { state, formAction, isPending };
}

export function AddOrderLinePanel({
  orders,
  stones,
  defaultThicknessMm,
  defaultUnitPrice,
  currencySymbol,
}: {
  orders: Array<{ id: number; order_number: string; customerName: string }>;
  stones: Array<{ id: number; name: string }>;
  defaultThicknessMm: number;
  defaultUnitPrice: number;
  currencySymbol: string;
}) {
  const { state, formAction, isPending } = useOrderToast(addOrderLineAction);

  if (orders.length === 0) return null;

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            Add Additional Stone Line to Existing Order (Multi-Line ERP Order)
          </h2>
          <p className="text-[11px] text-outline">
            Attach multiple marble varieties, thicknesses, and unit prices under a single sales order
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? "Adding..." : "Add Line"}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="lg:col-span-2">
          <label className="block text-[10px] uppercase text-outline mb-1">
            Target Order *
          </label>
          <select
            name="orderId"
            required
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
          >
            <option value="">Select Order...</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} — {o.customerName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Stone Variety
          </label>
          <select
            name="stoneId"
            defaultValue=""
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
          >
            <option value="">Any / Mixed Stone</option>
            {stones.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Thickness (mm)
          </label>
          <input
            type="number"
            name="thicknessMm"
            defaultValue={defaultThicknessMm}
            min={5}
            max={200}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Required Area (m²) *
          </label>
          <input
            type="number"
            step="0.1"
            name="requiredAreaM2"
            required
            placeholder="e.g. 250"
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>

        <div>
          <label className="block text-[10px] uppercase text-outline mb-1">
            Unit Price ({currencySymbol}/m²)
          </label>
          <input
            type="number"
            step="0.1"
            name="unitPricePerM2"
            defaultValue={defaultUnitPrice}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
          />
        </div>
      </div>
    </form>
  );
}

export function OrderStatusControl({
  orderId,
  currentStatus,
}: {
  orderId: number;
  currentStatus: string;
}) {
  const { formAction, isPending } = useOrderToast(updateOrderStatusAction);

  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="orderId" value={orderId} />
      <select
        name="status"
        defaultValue={currentStatus}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface uppercase"
      >
        <option value="draft">draft</option>
        <option value="confirmed">confirmed</option>
        <option value="in_production">in_production</option>
        <option value="fulfilled">fulfilled</option>
        <option value="cancelled">cancelled</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : "Set"}
      </button>
    </form>
  );
}

export function DeleteOrderLineButton({ lineId }: { lineId: number }) {
  const { formAction, isPending } = useOrderToast(deleteOrderLineAction);
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="lineId" value={lineId} />
      <button
        type="submit"
        disabled={isPending}
        title="Remove unallocated line"
        className="px-1.5 py-0.5 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase disabled:opacity-50 cursor-pointer"
      >
        {isPending ? "..." : "×"}
      </button>
    </form>
  );
}
