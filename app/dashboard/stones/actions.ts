"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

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

export async function addStoneAliasAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = addAliasSchema.safeParse({
    stoneId: formData.get("stoneId"),
    alias: formData.get("alias"),
    hardness: formData.get("hardness"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid stone alias input");
  }

  const supabase = await createUserServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("stones")
    .select("aliases, hardness")
    .eq("id", parsed.data.stoneId)
    .single();

  if (fetchError || !existing) {
    throw new Error(fetchError?.message ?? "Stone not found");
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
    throw new Error(updateError.message);
  }

  revalidatePath("/dashboard/stones");
}

export async function createStoneAction(formData: FormData) {
  await requireRole(["admin", "supervisor"]);

  const parsed = createStoneSchema.safeParse({
    name: formData.get("name"),
    aliases: formData.get("aliases") || "",
    hardness: formData.get("hardness"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid stone data");
  }

  const aliasList = Array.from(
    new Set(
      [
        parsed.data.name.toLowerCase().trim(),
        ...(parsed.data.aliases ?? "")
          .split(",")
          .map((s) => s.toLowerCase().trim())
          .filter(Boolean),
      ]
    )
  );

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("stones").insert({
    name: parsed.data.name,
    aliases: aliasList,
    hardness: parsed.data.hardness,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/stones");
}

