"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import type { ActionResult } from "@/lib/platform-config";
import {
  createRawBlockAction,
  createSlabBundleAction,
  updateRawBlockStatusAction,
  updateSlabBundleStatusAction,
} from "./actions";

function useYardToast(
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

export function RegisterRawBlockForm({
  stones,
  currencySymbol,
}: {
  stones: Array<{ id: number; name: string }>;
  currencySymbol: string;
}) {
  const { state, formAction, isPending } = useYardToast(createRawBlockAction);

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            Receive Raw Marble Block (raw_blocks)
          </h2>
          <p className="text-[11px] text-outline">
            Log incoming quarry blocks with dimensions (mm) and purchase cost for true material costing &amp; yield optimization
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? "Saving..." : "Receive Block"}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <input
          type="text"
          name="blockCode"
          required
          placeholder="Block Code (e.g. BLK-2026-01)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface uppercase"
        />
        <select
          name="stoneId"
          required
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        >
          <option value="">Stone Variety *</option>
          {stones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          name="lengthMm"
          required
          placeholder="Length mm (e.g. 2900)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="widthMm"
          required
          placeholder="Width mm (e.g. 1800)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          name="heightMm"
          required
          placeholder="Height mm (e.g. 1650)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.01"
          name="purchaseCost"
          required
          placeholder={`Cost (${currencySymbol})`}
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="text"
          name="quarry"
          placeholder="Quarry (e.g. Galala / Sinai)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="text"
          name="supplier"
          placeholder="Supplier"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="number"
          step="0.1"
          name="weightTons"
          placeholder="Weight (tons)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="text"
          name="location"
          placeholder="Yard Zone (e.g. Yard A-3)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
        <input
          type="text"
          name="notes"
          placeholder="Notes / Grade..."
          className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        />
      </div>
    </form>
  );
}

export function RegisterSlabBundleForm({
  stones,
  recentOps,
  defaultThicknessMm,
}: {
  stones: Array<{ id: number; name: string }>;
  recentOps: Array<{ operation_id: number | null; stone_names: string | null }>;
  defaultThicknessMm: number;
}) {
  const { state, formAction, isPending } = useYardToast(createSlabBundleAction);

  return (
    <form
      action={formAction}
      className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            Register Finished Slab Bundle (slab_bundles)
          </h2>
          <p className="text-[11px] text-outline">
            Track finished marble slab bundles by thickness, quality grade (A/B/C/reject), area, and warehouse rack
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-1.5 rounded-lg bg-tertiary text-on-tertiary font-bold uppercase hover:bg-tertiary-fixed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? "Saving..." : "Add Bundle"}
        </button>
      </div>

      {state && !state.ok && (
        <div className="px-3 py-2 rounded-lg bg-error-container/50 border border-error/50 text-error">
          {state.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
        <input
          type="text"
          name="bundleCode"
          required
          placeholder="Bundle # (e.g. BND-101)"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface uppercase"
        />
        <select
          name="stoneId"
          required
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface font-sans"
        >
          <option value="">Stone *</option>
          {stones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          name="operationId"
          defaultValue=""
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        >
          <option value="">Source OP (opt)</option>
          {recentOps.map((o) => (
            <option key={o.operation_id ?? 0} value={o.operation_id ?? 0}>
              OP #{o.operation_id}
            </option>
          ))}
        </select>
        <input
          type="number"
          name="thicknessMm"
          defaultValue={defaultThicknessMm}
          placeholder="Thick mm"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <select
          name="grade"
          defaultValue="A"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        >
          <option value="A">Grade A (Prime)</option>
          <option value="B">Grade B (Commercial)</option>
          <option value="C">Grade C</option>
          <option value="reject">Reject</option>
        </select>
        <input
          type="number"
          name="slabCount"
          required
          placeholder="Slabs"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
        <input
          type="number"
          step="0.1"
          name="areaM2"
          required
          placeholder="Area m²"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-on-surface"
        />
      </div>
    </form>
  );
}

export function BlockStatusControl({
  id,
  status,
}: {
  id: number;
  status: string;
}) {
  const { formAction, isPending } = useYardToast(updateRawBlockStatusAction);
  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface"
      >
        <option value="in_yard">in_yard</option>
        <option value="on_saw">on_saw</option>
        <option value="consumed">consumed</option>
        <option value="sold">sold</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : "Set"}
      </button>
    </form>
  );
}

export function BundleStatusControl({
  id,
  status,
}: {
  id: number;
  status: string;
}) {
  const { formAction, isPending } = useYardToast(updateSlabBundleStatusAction);
  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        className="bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 text-[11px] text-on-surface"
      >
        <option value="in_stock">in_stock</option>
        <option value="reserved">reserved</option>
        <option value="shipped">shipped</option>
      </select>
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-0.5 rounded bg-tertiary text-on-tertiary text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : "Set"}
      </button>
    </form>
  );
}
