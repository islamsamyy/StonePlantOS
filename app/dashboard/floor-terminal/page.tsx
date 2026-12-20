import { redirect } from "next/navigation";
import { AuthError, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import { getDashboardLocale } from "@/lib/i18n/server";
import { createL } from "@/lib/i18n";
import { getPlatformConfig } from "@/lib/platform-config-server";
import { PageHeroBanner } from "../components/PageHeroBanner";
import {
  FloorTerminalClient,
  type FloorBlockOption,
  type FloorBundleOption,
  type FloorInventoryOption,
  type FloorMachineOption,
  type FloorSlabOption,
} from "./FloorTerminalClient";
import type { StageType } from "@/lib/stoneplant";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Floor Terminal | WireCut OS",
  description:
    "Tablet-first multi-stage floor terminal for resin, polishing, cut-to-size, QR scanning, consumables, and offline queuing",
};

interface UntypedSelectQuery {
  select: (cols: string) => {
    order: (col: string, opts?: { ascending?: boolean }) => {
      limit: (n: number) => Promise<{
        data: unknown[] | null;
        error: { message: string } | null;
      }>;
    };
  };
}

export default async function FloorTerminalPage() {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
  } catch (err) {
    if (err instanceof AuthError) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [supabase, config, locale] = await Promise.all([
    createUserServerClient(),
    getPlatformConfig(),
    getDashboardLocale(),
  ]);

  const hasAnyDownstreamStage =
    config.feature_flags.modules.stage_resin ||
    config.feature_flags.modules.stage_polishing ||
    config.feature_flags.modules.stage_cut_to_size;
  if (!hasAnyDownstreamStage) {
    redirect("/dashboard");
  }

  const l = createL(locale);

  const db = supabase as unknown as {
    from: (table: string) => UntypedSelectQuery;
  };

  let [machinesRes, bundlesRes, slabsRes, blocksRes, inventoryRes] =
    await Promise.all([
      db
        .from("machines")
        .select("code, name, stage_type, machine_type")
        .order("code", { ascending: true })
        .limit(100),
      db
        .from("slab_bundles")
        .select(
          "id, bundle_code, stone_name, grade, slab_count, area_m2, current_stage, is_serialized"
        )
        .order("produced_at", { ascending: false })
        .limit(200),
      db
        .from("slabs")
        .select(
          "id, slab_code, bundle_id, net_area_m2, grade, current_stage, status, slab_bundles(stone_name)"
        )
        .order("created_at", { ascending: false })
        .limit(200),
      db
        .from("raw_blocks")
        .select("id, block_code, stone_name, status")
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("inventory_items")
        .select("id, sku, name, category, unit, unit_cost, qty_on_hand")
        .order("name", { ascending: true })
        .limit(200),
    ]);

  // Graceful fallback when StonePlant migrations (030-032) are not yet applied
  const isMissingSchema = (msg?: string) =>
    Boolean(msg && (msg.includes("does not exist") || msg.includes("schema cache")));

  if (machinesRes.error && isMissingSchema(machinesRes.error.message)) {
    machinesRes = await db
      .from("machines")
      .select("code, name")
      .order("code", { ascending: true })
      .limit(100);
  }
  if (bundlesRes.error && isMissingSchema(bundlesRes.error.message)) {
    bundlesRes = await db
      .from("slab_bundles")
      .select("id, bundle_code, stone_name, grade, slab_count, area_m2")
      .order("produced_at", { ascending: false })
      .limit(200);
  }

  if (machinesRes.error && !isMissingSchema(machinesRes.error.message)) {
    console.error("[floor-terminal] machines query failed:", machinesRes.error.message);
  }
  if (bundlesRes.error && !isMissingSchema(bundlesRes.error.message)) {
    console.error("[floor-terminal] slab_bundles query failed:", bundlesRes.error.message);
  }
  if (slabsRes.error && !isMissingSchema(slabsRes.error.message)) {
    console.error("[floor-terminal] slabs query failed:", slabsRes.error.message);
  }
  if (blocksRes.error && !isMissingSchema(blocksRes.error.message)) {
    console.error("[floor-terminal] raw_blocks query failed:", blocksRes.error.message);
  }
  if (inventoryRes.error && !isMissingSchema(inventoryRes.error.message)) {
    console.error("[floor-terminal] inventory_items query failed:", inventoryRes.error.message);
  }

  const machines = ((machinesRes.data ?? []) as Array<Record<string, unknown>>).map(
    (m): FloorMachineOption => ({
      code: String(m.code ?? ""),
      name: String(m.name ?? m.code ?? ""),
      stage_type: (String(m.stage_type ?? "sawing") as StageType),
      machine_type: String(m.machine_type ?? "multi_wire"),
    })
  );

  const bundles = ((bundlesRes.data ?? []) as Array<Record<string, unknown>>).map(
    (b): FloorBundleOption => ({
      id: Number(b.id),
      bundle_code: String(b.bundle_code ?? ""),
      stone_name: String(b.stone_name ?? ""),
      grade: String(b.grade ?? "A"),
      slab_count: Number(b.slab_count ?? 0),
      area_m2: Number(b.area_m2 ?? 0),
      current_stage: String(b.current_stage ?? "raw_sawn"),
      is_serialized: Boolean(b.is_serialized),
    })
  );

  const slabs = ((slabsRes.data ?? []) as Array<Record<string, unknown>>).map(
    (s): FloorSlabOption => {
      const sbRel = s.slab_bundles;
      const joinedStone = Array.isArray(sbRel)
        ? String((sbRel[0] as Record<string, unknown> | undefined)?.stone_name ?? "")
        : sbRel && typeof sbRel === "object"
          ? String((sbRel as Record<string, unknown>).stone_name ?? "")
          : "";
      return {
        id: Number(s.id),
        slab_code: String(s.slab_code ?? ""),
        bundle_id: Number(s.bundle_id ?? 0),
        stone_name: joinedStone || String(s.stone_name ?? ""),
        net_area_m2: Number(s.net_area_m2 ?? 0),
        grade: String(s.grade ?? "A"),
        current_stage: String(s.current_stage ?? "raw_sawn"),
        status: String(s.status ?? "in_stock"),
      };
    }
  );

  const blocks = ((blocksRes.data ?? []) as Array<Record<string, unknown>>).map(
    (blk): FloorBlockOption => ({
      id: Number(blk.id),
      block_code: String(blk.block_code ?? ""),
      stone_name: String(blk.stone_name ?? ""),
      status: String(blk.status ?? "in_yard"),
    })
  );

  const inventoryItems = (
    (inventoryRes.data ?? []) as Array<Record<string, unknown>>
  ).map(
    (it): FloorInventoryOption => ({
      id: Number(it.id),
      item_code: String(it.sku ?? ""),
      name: String(it.name ?? ""),
      category: String(it.category ?? ""),
      unit: String(it.unit ?? "unit"),
      unit_cost: Number(it.unit_cost ?? 0),
      stock_qty: Number(it.qty_on_hand ?? 0),
    })
  );

  return (
    <div className="p-space-lg space-y-space-lg max-w-[1440px] mx-auto w-full">
      <PageHeroBanner
        icon="tablet_mac"
        sectionTag={l("SHOP FLOOR MES", "نظام تنفيذ أرضية المصنع")}
        title={l("Floor Terminal", "محطة أرضية المصنع")}
        description={l(
          "Record resin, polishing, and cut-to-size stage runs with QR scanning, consumable deduction, breakage tracking, and offline queuing.",
          "تسجيل مراحل الريزن والتلميع والتفصيل عبر مسح QR وخصم المستهلكات وتتبع الكسر والعمل دون اتصال."
        )}
      />

      <FloorTerminalClient
        machines={machines}
        bundles={bundles}
        slabs={slabs}
        blocks={blocks}
        inventoryItems={inventoryItems}
        currencySymbol={config.localization_config.currency_symbol}
      />
    </div>
  );
}
