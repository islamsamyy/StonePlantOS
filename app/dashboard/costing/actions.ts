"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const updateCostInputsSchema = z.object({
  wirePricePerM: z.coerce.number().nonnegative(),
  electricityPricePerKwh: z.coerce.number().nonnegative(),
  labourRatePerH: z.coerce.number().nonnegative(),
  depreciationPerH: z.coerce.number().nonnegative(),
  sellingPricePerM2: z.coerce.number().nonnegative(),
});

export async function updateGlobalCostInputsAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "accountant"]);

  const parsed = updateCostInputsSchema.safeParse({
    wirePricePerM: formData.get("wirePricePerM"),
    electricityPricePerKwh: formData.get("electricityPricePerKwh"),
    labourRatePerH: formData.get("labourRatePerH"),
    depreciationPerH: formData.get("depreciationPerH"),
    sellingPricePerM2: formData.get("sellingPricePerM2"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid costing parameters");
  }

  const supabase = await createUserServerClient();

  const { data: existing } = await supabase
    .from("cost_inputs")
    .select("id")
    .is("stone_id", null)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("cost_inputs")
      .update({
        wire_price_per_m: parsed.data.wirePricePerM,
        electricity_price_per_kwh: parsed.data.electricityPricePerKwh,
        labour_rate_per_h: parsed.data.labourRatePerH,
        depreciation_per_h: parsed.data.depreciationPerH,
        selling_price_per_m2: parsed.data.sellingPricePerM2,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("cost_inputs").insert({
      stone_id: null,
      wire_price_per_m: parsed.data.wirePricePerM,
      electricity_price_per_kwh: parsed.data.electricityPricePerKwh,
      labour_rate_per_h: parsed.data.labourRatePerH,
      depreciation_per_h: parsed.data.depreciationPerH,
      selling_price_per_m2: parsed.data.sellingPricePerM2,
    });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/dashboard/costing");
  revalidatePath("/dashboard/energy");
  revalidatePath("/dashboard/wires");
}

