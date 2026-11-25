"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import type { ActionResult } from "@/lib/platform-config";
import {
  createWarehouseLocationAction,
  deleteWarehouseLocationAction,
} from "./actions";

export interface WarehouseLocationItem {
  id: number;
  code: string;
  name: string;
  zone_type: string;
}

function useWhToast(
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

function DeleteLocBtn({ id }: { id: number }) {
  const { formAction, isPending } = useWhToast(deleteWarehouseLocationAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        title="Delete warehouse location"
        className="px-1.5 py-0.5 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
      >
        {isPending ? "..." : "Remove"}
      </button>
    </form>
  );
}

export default function WarehouseLocationsPanel({
  locations,
  canManage,
}: {
  locations: WarehouseLocationItem[];
  canManage: boolean;
}) {
  const { state, formAction, isPending } = useWhToast(
    createWarehouseLocationAction
  );

  return (
    <div className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold font-sans">
            Warehouse &amp; Storage Locations (inventory_locations)
          </h2>
          <p className="text-[11px] text-outline">
            Organize diamond wire racks, guide roller rooms, coolant tanks, and spare-parts bins
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-secondary/10 text-secondary text-[10px] uppercase font-bold">
          {locations.length} ZONES
        </span>
      </div>

      {canManage && (
        <form
          action={formAction}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60"
        >
          <input
            type="text"
            name="code"
            required
            placeholder="Code (e.g. WH-WIRE)"
            className="bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-on-surface uppercase"
          />
          <input
            type="text"
            name="name"
            required
            placeholder="Location Name (e.g. Wire Rack A)"
            className="bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-on-surface font-sans"
          />
          <select
            name="zoneType"
            defaultValue="warehouse"
            className="bg-surface-container border border-outline-variant rounded px-2 py-1.5 text-on-surface"
          >
            <option value="warehouse">warehouse</option>
            <option value="shop_floor">shop_floor</option>
            <option value="chemical_storage">chemical_storage</option>
            <option value="maintenance_bay">maintenance_bay</option>
          </select>
          <button
            type="submit"
            disabled={isPending}
            className="bg-secondary text-on-secondary rounded px-3 py-1.5 font-bold uppercase hover:bg-secondary-fixed disabled:opacity-50 cursor-pointer"
          >
            {isPending ? "Adding..." : "Add Location"}
          </button>
          {state && !state.ok && (
            <div className="sm:col-span-4 text-error">{state.message}</div>
          )}
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {locations.map((loc) => (
          <div
            key={loc.id}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60"
          >
            <span className="text-secondary font-bold">{loc.code}</span>
            <span className="font-sans text-on-surface">{loc.name}</span>
            <span className="text-[10px] text-outline">({loc.zone_type})</span>
            {canManage && <DeleteLocBtn id={loc.id} />}
          </div>
        ))}
      </div>
    </div>
  );
}
