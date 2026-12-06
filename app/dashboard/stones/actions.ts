"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";

export interface StoneActionResult extends ActionResult {
  stoneId?: number;
}

const addAliasSchema = z.object({
  stoneId: z.coerce.number().int().positive(),
  alias: z.string().trim().min(1, "Alias cannot be empty").max(80),
  hardness: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(10).nullable()
  ),
});

const createStoneSchema = z.object({
  name: z.string().trim().min(2, "Stone name required").max(80),
  aliases: z.string().trim().optional(),
  hardness: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(10).nullable()
  ),
});

const updateStoneSchema = z.object({
  id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Stone name required").max(80),
  aliases: z.string().trim().optional(),
  hardness: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(10).nullable()
  ),
});

function parseAliasList(name: string, rawAliases?: string): string[] {
  return Array.from(
    new Set(
      [
        name.toLowerCase().trim(),
        ...(rawAliases ?? "")
          .split(",")
          .map((s) => s.toLowerCase().trim())
          .filter(Boolean),
      ].filter(Boolean)
    )
  );
}

function revalidateStonePaths(stoneId?: number) {
  revalidatePath("/dashboard/stones");
  if (stoneId) {
    revalidatePath(`/dashboard/stones/${stoneId}`);
  }
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard/block-yard");
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/costing");
  revalidatePath("/dashboard");
}

export async function addStoneAliasAction(formData: FormData) {
  const res = await addStoneAliasResultAction(null, formData);
  if (!res.ok) throw new Error(res.message);
}

export async function addStoneAliasResultAction(
  _prev: StoneActionResult | null,
  formData: FormData
): Promise<StoneActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = addAliasSchema.safeParse({
      stoneId: formData.get("stoneId"),
      alias: formData.get("alias"),
      hardness: formData.get("hardness"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid stone alias input.",
      };
    }

    const supabase = await createUserServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from("stones")
      .select("name, aliases, hardness")
      .eq("id", parsed.data.stoneId)
      .single();

    if (fetchError || !existing) {
      return {
        ok: false,
        message: fetchError?.message ?? "Stone not found.",
      };
    }

    const nextAliases = Array.from(
      new Set([...(existing.aliases ?? []), parsed.data.alias.toLowerCase().trim()])
    );

    const { error: updateError } = await supabase
      .from("stones")
      .update({
        aliases: nextAliases,
        hardness:
          parsed.data.hardness !== null ? parsed.data.hardness : existing.hardness,
      })
      .eq("id", parsed.data.stoneId);

    if (updateError) {
      return { ok: false, message: updateError.message };
    }

    revalidateStonePaths(parsed.data.stoneId);
    return {
      ok: true,
      message: `Added alias "${parsed.data.alias}" to ${existing.name}.`,
      stoneId: parsed.data.stoneId,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update stone alias.",
    };
  }
}

export async function createStoneAction(formData: FormData) {
  const res = await createStoneResultAction(null, formData);
  if (!res.ok) throw new Error(res.message);
}

export async function createStoneResultAction(
  _prev: StoneActionResult | null,
  formData: FormData
): Promise<StoneActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = createStoneSchema.safeParse({
      name: formData.get("name"),
      aliases: formData.get("aliases") || "",
      hardness: formData.get("hardness"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid stone data.",
      };
    }

    const aliasList = parseAliasList(parsed.data.name, parsed.data.aliases);
    const supabase = await createUserServerClient();
    const { data: inserted, error } = await supabase
      .from("stones")
      .insert({
        name: parsed.data.name,
        aliases: aliasList,
        hardness: parsed.data.hardness,
      })
      .select("id")
      .single();

    if (error) {
      return {
        ok: false,
        message: error.message.includes("duplicate")
          ? `Stone "${parsed.data.name}" already exists.`
          : error.message,
      };
    }

    revalidateStonePaths(inserted?.id);
    return {
      ok: true,
      message: `Stone "${parsed.data.name}" registered.`,
      stoneId: inserted?.id,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to create stone.",
    };
  }
}

export async function updateStoneAction(
  _prev: StoneActionResult | null,
  formData: FormData
): Promise<StoneActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    const parsed = updateStoneSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      aliases: formData.get("aliases") || "",
      hardness: formData.get("hardness"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid stone update.",
      };
    }

    const d = parsed.data;
    const supabase = await createUserServerClient();

    const { data: existing, error: fetchErr } = await supabase
      .from("stones")
      .select("id, name")
      .eq("id", d.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { ok: false, message: fetchErr?.message ?? "Stone not found." };
    }

    const isRename = existing.name !== d.name;
    if (isRename) {
      const { data: conflict } = await supabase
        .from("stones")
        .select("id")
        .ilike("name", d.name)
        .neq("id", d.id)
        .maybeSingle();

      if (conflict) {
        return {
          ok: false,
          message: `Stone "${d.name}" already exists. Use Merge Duplicate Stones to combine them.`,
        };
      }
    }

    const aliasList = parseAliasList(d.name, d.aliases);
    const { error } = await supabase
      .from("stones")
      .update({
        name: d.name,
        aliases: aliasList,
        hardness: d.hardness,
      })
      .eq("id", d.id);

    if (error) {
      return { ok: false, message: error.message };
    }

    // Keep denormalized stone_name columns synced on rename
    if (isRename) {
      await Promise.all([
        supabase
          .from("operation_stones")
          .update({ stone_name: d.name })
          .eq("stone_id", d.id),
        supabase
          .from("order_lines")
          .update({ stone_name: d.name })
          .eq("stone_id", d.id),
        supabase
          .from("raw_blocks")
          .update({ stone_name: d.name })
          .eq("stone_id", d.id),
        supabase
          .from("slab_bundles")
          .update({ stone_name: d.name })
          .eq("stone_id", d.id),
      ]);
    }

    revalidateStonePaths(d.id);
    return {
      ok: true,
      message: `Stone "${d.name}" updated.`,
      stoneId: d.id,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update stone.",
    };
  }
}

export async function deleteStoneAction(id: number): Promise<StoneActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid stone ID." };
    }

    const supabase = await createUserServerClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("stones")
      .select("id, name")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { ok: false, message: fetchErr?.message ?? "Stone not found." };
    }

    const [opStonesRes, orderLinesRes] = await Promise.all([
      supabase
        .from("operation_stones")
        .select("id", { count: "exact", head: true })
        .eq("stone_id", id),
      supabase
        .from("order_lines")
        .select("id", { count: "exact", head: true })
        .eq("stone_id", id),
    ]);

    const opCount = opStonesRes.count ?? 0;
    const orderCount = orderLinesRes.count ?? 0;
    if (opCount > 0 || orderCount > 0) {
      return {
        ok: false,
        message: `Cannot delete "${existing.name}" because it is linked to ${opCount} cut block(s) and ${orderCount} order line(s). Use Merge Duplicate Stones instead.`,
      };
    }

    const { error } = await supabase.from("stones").delete().eq("id", id);
    if (error) {
      return { ok: false, message: error.message };
    }

    revalidateStonePaths(id);
    return {
      ok: true,
      message: `Stone "${existing.name}" deleted.`,
      stoneId: id,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete stone.",
    };
  }
}

export async function mergeStonesAction(
  sourceId: number,
  targetId: number
): Promise<StoneActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);

    if (!Number.isFinite(sourceId) || !Number.isFinite(targetId) || sourceId <= 0 || targetId <= 0) {
      return { ok: false, message: "Select both a source and target stone." };
    }
    if (sourceId === targetId) {
      return { ok: false, message: "Source and target stones must be different." };
    }

    const supabase = await createUserServerClient();
    const { data: rows, error: fetchErr } = await supabase
      .from("stones")
      .select("id, name, aliases, hardness")
      .in("id", [sourceId, targetId]);

    if (fetchErr) return { ok: false, message: fetchErr.message };

    const source = (rows ?? []).find((r) => r.id === sourceId);
    const target = (rows ?? []).find((r) => r.id === targetId);
    if (!source || !target) {
      return { ok: false, message: "Source or target stone not found." };
    }

    // Reassign all child records from source -> target
    const results = await Promise.all([
      supabase
        .from("operation_stones")
        .update({ stone_id: target.id, stone_name: target.name })
        .eq("stone_id", source.id),
      supabase
        .from("order_lines")
        .update({ stone_id: target.id, stone_name: target.name })
        .eq("stone_id", source.id),
      supabase
        .from("raw_blocks")
        .update({ stone_id: target.id, stone_name: target.name })
        .eq("stone_id", source.id),
      supabase
        .from("slab_bundles")
        .update({ stone_id: target.id, stone_name: target.name })
        .eq("stone_id", source.id),
    ]);

    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) {
      return { ok: false, message: firstErr.message };
    }

    // Merge aliases into target so future CSV imports normalize automatically
    const mergedAliases = Array.from(
      new Set([
        ...(target.aliases ?? []),
        ...(source.aliases ?? []),
        source.name.toLowerCase().trim(),
        target.name.toLowerCase().trim(),
      ])
    ).filter(Boolean);

    await supabase
      .from("stones")
      .update({
        aliases: mergedAliases,
        hardness: target.hardness ?? source.hardness,
      })
      .eq("id", target.id);

    const { error: delErr } = await supabase
      .from("stones")
      .delete()
      .eq("id", source.id);

    if (delErr) {
      return { ok: false, message: delErr.message };
    }

    revalidateStonePaths(source.id);
    revalidateStonePaths(target.id);
    return {
      ok: true,
      message: `Merged "${source.name}" into "${target.name}" and preserved aliases.`,
      stoneId: target.id,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to merge stones.",
    };
  }
}
