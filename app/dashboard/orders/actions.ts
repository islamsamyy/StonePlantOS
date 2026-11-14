"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(50).optional(),
  email: z.string().trim().max(120).optional(),
});

const createOrderSchema = z.object({
  orderNumber: z.string().trim().min(2).max(60),
  customerId: z.coerce.number().int().positive(),
  dueDate: z.string().trim().optional(),
  stoneId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  thicknessMm: z.coerce.number().int().min(5).max(200),
  requestedAreaM2: z.coerce.number().positive(),
  unitPriceUsd: z.coerce.number().nonnegative(),
});

const allocateOrderSchema = z.object({
  orderLineId: z.coerce.number().int().positive(),
  operationId: z.coerce.number().int().positive(),
  allocatedSlabs: z.coerce.number().int().nonnegative(),
  allocatedAreaM2: z.coerce.number().positive(),
});

const logQualitySchema = z.object({
  operationId: z.coerce.number().int().positive(),
  rejectedSlabs: z.coerce.number().int().nonnegative(),
  thicknessMinMm: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? 19.5 : Number(v)),
    z.number().positive()
  ),
  thicknessMaxMm: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? 20.5 : Number(v)),
    z.number().positive()
  ),
  defectReason: z.string().trim().max(240).optional(),
});

export async function createCustomerAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "accountant"]);

  const parsed = createCustomerSchema.safeParse({
    name: formData.get("name"),
    contactName: formData.get("contactName") || undefined,
    phone: formData.get("phone") || undefined,
    email: formData.get("email") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid customer data");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("customers").insert({
    code: `CUST-${Date.now().toString().slice(-5)}`,
    name: parsed.data.name,
    contact_name: parsed.data.contactName ?? null,
    phone: parsed.data.phone ?? null,
    email: parsed.data.email ?? null,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/orders");
}

export async function createOrderWithLineAction(formData: FormData) {
  await requireRole(["admin", "supervisor", "accountant"]);

  const parsed = createOrderSchema.safeParse({
    orderNumber: formData.get("orderNumber"),
    customerId: formData.get("customerId"),
    dueDate: formData.get("dueDate") || undefined,
    stoneId: formData.get("stoneId"),
    thicknessMm: formData.get("thicknessMm") || 20,
    requestedAreaM2: formData.get("requestedAreaM2"),
    unitPriceUsd: formData.get("unitPriceUsd") || 45,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid sales order");
  }

  const supabase = await createUserServerClient();
  const { data: order, error: ordErr } = await supabase
    .from("orders")
    .insert({
      order_number: parsed.data.orderNumber,
      customer_id: parsed.data.customerId,
      due_date: parsed.data.dueDate || null,
      status: "confirmed",
    })
    .select("id")
    .single();

  if (ordErr || !order) {
    throw new Error(ordErr?.message ?? "Failed to create order");
  }

  let stoneName = "Marble Slab";
  if (parsed.data.stoneId) {
    const { data: stoneRow } = await supabase
      .from("stones")
      .select("name")
      .eq("id", parsed.data.stoneId)
      .maybeSingle();
    if (stoneRow?.name) {
      stoneName = stoneRow.name;
    }
  }

  const { error: lineErr } = await supabase.from("order_lines").insert({
    order_id: order.id,
    stone_id: parsed.data.stoneId,
    stone_name: stoneName,
    thickness_mm: parsed.data.thicknessMm,
    required_area_m2: parsed.data.requestedAreaM2,
    unit_price_per_m2: parsed.data.unitPriceUsd,
  });

  if (lineErr) throw new Error(lineErr.message);
  revalidatePath("/dashboard/orders");
}

export async function allocateOperationToOrderLineAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "accountant"]);

  const parsed = allocateOrderSchema.safeParse({
    orderLineId: formData.get("orderLineId"),
    operationId: formData.get("operationId"),
    allocatedSlabs: formData.get("allocatedSlabs") || 0,
    allocatedAreaM2: formData.get("allocatedAreaM2"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid allocation");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("order_allocations").insert({
    order_line_id: parsed.data.orderLineId,
    operation_id: parsed.data.operationId,
    allocated_slabs: parsed.data.allocatedSlabs,
    allocated_area_m2: parsed.data.allocatedAreaM2,
    allocated_by: actor.id,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/orders");
}

export async function createQualityRecordAction(formData: FormData) {
  const actor = await requireRole(["admin", "supervisor", "operator"]);

  const parsed = logQualitySchema.safeParse({
    operationId: formData.get("operationId"),
    rejectedSlabs: formData.get("rejectedSlabs") || 0,
    thicknessMinMm: formData.get("thicknessMinMm"),
    thicknessMaxMm: formData.get("thicknessMaxMm"),
    defectReason: formData.get("defectReason") || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid quality record");
  }

  const supabase = await createUserServerClient();
  const { error } = await supabase.from("quality_records").insert({
    operation_id: parsed.data.operationId,
    rejected_slabs: parsed.data.rejectedSlabs,
    measured_min_mm: parsed.data.thicknessMinMm,
    measured_max_mm: parsed.data.thicknessMaxMm,
    target_thickness_mm: 20,
    reject_cause: parsed.data.defectReason ?? null,
    inspector: actor.email,
    status: parsed.data.rejectedSlabs > 0 ? "reject" : "pass",
  });

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/orders");
}
