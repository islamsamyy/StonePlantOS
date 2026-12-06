"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/platform-config";
import { getPlatformConfig } from "@/lib/platform-config-server";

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

const addOrderLineSchema = z.object({
  orderId: z.coerce.number().int().positive("Select an existing order"),
  stoneId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  stoneNameFallback: z.string().trim().max(120).optional(),
  thicknessMm: z.coerce.number().int().min(5).max(200).default(20),
  requiredAreaM2: z.coerce.number().positive("Target area must be > 0"),
  requiredSlabs: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().nonnegative().nullable()
  ),
  unitPricePerM2: z.coerce.number().nonnegative().default(68),
});

const updateOrderStatusSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  status: z.enum(["draft", "confirmed", "in_production", "fulfilled", "cancelled"]),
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
  const config = await getPlatformConfig();

  const parsed = createOrderSchema.safeParse({
    orderNumber: formData.get("orderNumber"),
    customerId: formData.get("customerId"),
    dueDate: formData.get("dueDate") || undefined,
    stoneId: formData.get("stoneId"),
    thicknessMm: formData.get("thicknessMm") || config.erp_config.default_slab_thickness_mm,
    requestedAreaM2: formData.get("requestedAreaM2"),
    unitPriceUsd: formData.get("unitPriceUsd") || config.erp_config.default_selling_price_per_m2,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid sales order");
  }

  const supabase = await createUserServerClient();
  const { error: rpcErr } = await supabase.rpc("create_order_with_line", {
    p_order_number: parsed.data.orderNumber,
    p_customer_id: parsed.data.customerId,
    p_due_date: parsed.data.dueDate || null,
    p_stone_id: parsed.data.stoneId,
    p_thickness_mm: parsed.data.thicknessMm,
    p_requested_area_m2: parsed.data.requestedAreaM2,
    p_unit_price_per_m2: parsed.data.unitPriceUsd,
  });

  if (rpcErr) {
    throw new Error(rpcErr.message);
  }
  revalidatePath("/dashboard/orders");
}

export async function addOrderLineAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    const config = await getPlatformConfig();

    const parsed = addOrderLineSchema.safeParse({
      orderId: formData.get("orderId"),
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      thicknessMm: formData.get("thicknessMm") || config.erp_config.default_slab_thickness_mm,
      requiredAreaM2: formData.get("requiredAreaM2"),
      requiredSlabs: formData.get("requiredSlabs"),
      unitPricePerM2: formData.get("unitPricePerM2") || config.erp_config.default_selling_price_per_m2,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid order line details.",
      };
    }

    const supabase = await createUserServerClient();
    let stoneName = parsed.data.stoneNameFallback || "Mixed / Any Stone";
    if (parsed.data.stoneId) {
      const { data: stoneRow } = await supabase
        .from("stones")
        .select("name")
        .eq("id", parsed.data.stoneId)
        .maybeSingle();
      if (stoneRow?.name) stoneName = stoneRow.name;
    }

    const { error } = await supabase.from("order_lines").insert({
      order_id: parsed.data.orderId,
      stone_id: parsed.data.stoneId,
      stone_name: stoneName,
      thickness_mm: parsed.data.thicknessMm,
      required_area_m2: parsed.data.requiredAreaM2,
      required_slabs: parsed.data.requiredSlabs,
      unit_price_per_m2: parsed.data.unitPricePerM2,
    });

    if (error) return { ok: false, message: error.message };

    revalidatePath("/dashboard/orders");
    revalidatePath(`/dashboard/orders/${parsed.data.orderId}/print`);
    return { ok: true, message: `Added "${stoneName}" line to order.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to add order line.",
    };
  }
}

export async function deleteOrderLineAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    const lineId = Number(formData.get("lineId"));
    if (!Number.isFinite(lineId) || lineId <= 0) {
      return { ok: false, message: "Invalid line ID." };
    }

    const supabase = await createUserServerClient();
    const { count } = await supabase
      .from("order_allocations")
      .select("id", { count: "exact", head: true })
      .eq("order_line_id", lineId);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: "Cannot delete line because slab allocations are already linked to it.",
      };
    }

    const { error } = await supabase.from("order_lines").delete().eq("id", lineId);
    if (error) return { ok: false, message: error.message };

    revalidatePath("/dashboard/orders");
    return { ok: true, message: "Order line removed." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to remove line.",
    };
  }
}

export async function updateOrderStatusAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);

    const parsed = updateOrderStatusSchema.safeParse({
      orderId: formData.get("orderId"),
      status: formData.get("status"),
    });

    if (!parsed.success) {
      return { ok: false, message: "Invalid order status." };
    }

    const [supabase, config] = await Promise.all([
      createUserServerClient(),
      getPlatformConfig(),
    ]);

    // Enforce Settings QC Gate before fulfilling an order
    if (
      parsed.data.status === "fulfilled" &&
      config.erp_config.require_qc_before_fulfill
    ) {
      const { data: orderLines } = await supabase
        .from("order_lines")
        .select("id")
        .eq("order_id", parsed.data.orderId);

      const lineIds = (orderLines ?? []).map((l) => l.id);
      if (lineIds.length > 0) {
        const { data: allocs } = await supabase
          .from("order_allocations")
          .select("operation_id")
          .in("order_line_id", lineIds);

        const opIds = Array.from(
          new Set((allocs ?? []).map((a) => a.operation_id))
        );
        if (opIds.length === 0) {
          return {
            ok: false,
            message:
              "QC Gate: Allocate at least one completed cut operation before marking this order fulfilled.",
          };
        }

        const { data: qcRows } = await supabase
          .from("quality_records")
          .select("operation_id")
          .in("operation_id", opIds);

        const inspectedOps = new Set((qcRows ?? []).map((q) => q.operation_id));
        const missingOps = opIds.filter((id) => !inspectedOps.has(id));
        if (missingOps.length > 0) {
          return {
            ok: false,
            message: `QC Gate active (Settings → ERP): Log quality inspection for OP #${missingOps.join(", #")} before fulfilling.`,
          };
        }
      }
    }

    const { error } = await supabase
      .from("orders")
      .update({ status: parsed.data.status })
      .eq("id", parsed.data.orderId);

    if (error) return { ok: false, message: error.message };

    revalidatePath("/dashboard/orders");
    revalidatePath(`/dashboard/orders/${parsed.data.orderId}/print`);
    return {
      ok: true,
      message: `Order status updated to "${parsed.data.status}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update order status.",
    };
  }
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
  const config = await getPlatformConfig();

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
    target_thickness_mm: config.erp_config.default_slab_thickness_mm,
    reject_cause: parsed.data.defectReason ?? null,
    inspector: actor.email,
    status: parsed.data.rejectedSlabs > 0 ? "rework" : "passed",
  });

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/orders");
}


export async function updateCustomerAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid customer ID." };
    }
    const parsed = createCustomerSchema.safeParse({
      name: formData.get("name"),
      contactName: formData.get("contactName") || undefined,
      phone: formData.get("phone") || undefined,
      email: formData.get("email") || undefined,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid customer data.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("customers")
      .update({
        name: parsed.data.name,
        contact_name: parsed.data.contactName ?? null,
        phone: parsed.data.phone ?? null,
        email: parsed.data.email ?? null,
      })
      .eq("id", id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/orders");
    return { ok: true, message: `Customer "${parsed.data.name}" updated.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update customer.",
    };
  }
}

export async function deleteCustomerAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid customer ID." };
    }
    const supabase = await createUserServerClient();
    const { count } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", id);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: `Cannot delete customer because ${count} sales order(s) are linked to them.`,
      };
    }

    const { error } = await supabase.from("customers").delete().eq("id", id);
    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/orders");
    return { ok: true, message: "Customer deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete customer.",
    };
  }
}

export async function updateOrderLineAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    const lineId = Number(formData.get("lineId"));
    const orderId = Number(formData.get("orderId"));
    if (!Number.isFinite(lineId) || lineId <= 0) {
      return { ok: false, message: "Invalid order line ID." };
    }

    const parsed = addOrderLineSchema.safeParse({
      orderId: Number.isFinite(orderId) && orderId > 0 ? orderId : 1,
      stoneId: formData.get("stoneId"),
      stoneNameFallback: formData.get("stoneNameFallback") || undefined,
      thicknessMm: formData.get("thicknessMm") || 20,
      requiredAreaM2: formData.get("requiredAreaM2"),
      requiredSlabs: formData.get("requiredSlabs"),
      unitPricePerM2: formData.get("unitPricePerM2") || 0,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid order line update.",
      };
    }

    const supabase = await createUserServerClient();
    let stoneName = parsed.data.stoneNameFallback || "Mixed / Any Stone";
    if (parsed.data.stoneId) {
      const { data: stoneRow } = await supabase
        .from("stones")
        .select("name")
        .eq("id", parsed.data.stoneId)
        .maybeSingle();
      if (stoneRow?.name) stoneName = stoneRow.name;
    }

    const { error } = await supabase
      .from("order_lines")
      .update({
        stone_id: parsed.data.stoneId,
        stone_name: stoneName,
        thickness_mm: parsed.data.thicknessMm,
        required_area_m2: parsed.data.requiredAreaM2,
        required_slabs: parsed.data.requiredSlabs,
        unit_price_per_m2: parsed.data.unitPricePerM2,
      })
      .eq("id", lineId);

    if (error) return { ok: false, message: error.message };

    const rawDueDate = formData.get("dueDate");
    if (Number.isFinite(orderId) && orderId > 0 && rawDueDate !== null) {
      await supabase
        .from("orders")
        .update({ due_date: String(rawDueDate).trim() || null })
        .eq("id", orderId);
    }

    revalidatePath("/dashboard/orders");
    if (Number.isFinite(orderId) && orderId > 0) {
      revalidatePath(`/dashboard/orders/${orderId}/print`);
    }
    return { ok: true, message: "Order line updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update order line.",
    };
  }
}

export async function deleteOrderAction(orderId: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "accountant"]);
    if (!Number.isFinite(orderId) || orderId <= 0) {
      return { ok: false, message: "Invalid order ID." };
    }
    const supabase = await createUserServerClient();
    const { data: orderLines } = await supabase
      .from("order_lines")
      .select("id")
      .eq("order_id", orderId);

    const lineIds = (orderLines ?? []).map((l) => l.id);
    if (lineIds.length > 0) {
      const { count } = await supabase
        .from("order_allocations")
        .select("id", { count: "exact", head: true })
        .in("order_line_id", lineIds);

      if ((count ?? 0) > 0) {
        return {
          ok: false,
          message: "Cannot delete order because slab allocations are linked to its lines.",
        };
      }
    }

    const { error } = await supabase.from("orders").delete().eq("id", orderId);
    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/orders");
    return { ok: true, message: "Sales order deleted." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete order.",
    };
  }
}

export async function updateQualityRecordAction(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor", "operator"]);
    const id = Number(formData.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid quality record ID." };
    }

    const parsed = logQualitySchema.safeParse({
      operationId: formData.get("operationId"),
      rejectedSlabs: formData.get("rejectedSlabs") || 0,
      thicknessMinMm: formData.get("thicknessMinMm"),
      thicknessMaxMm: formData.get("thicknessMaxMm"),
      defectReason: formData.get("defectReason") || undefined,
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? "Invalid quality record.",
      };
    }

    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("quality_records")
      .update({
        rejected_slabs: parsed.data.rejectedSlabs,
        measured_min_mm: parsed.data.thicknessMinMm,
        measured_max_mm: parsed.data.thicknessMaxMm,
        reject_cause: parsed.data.defectReason ?? null,
        status: parsed.data.rejectedSlabs > 0 ? "rework" : "passed",
      })
      .eq("id", id);

    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/orders");
    return { ok: true, message: `Quality record QC-${id} updated.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update quality record.",
    };
  }
}

export async function deleteQualityRecordAction(id: number): Promise<ActionResult> {
  try {
    await requireRole(["admin", "supervisor"]);
    if (!Number.isFinite(id) || id <= 0) {
      return { ok: false, message: "Invalid quality record ID." };
    }
    const supabase = await createUserServerClient();
    const { error } = await supabase
      .from("quality_records")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, message: error.message };
    revalidatePath("/dashboard/orders");
    return { ok: true, message: `Quality record QC-${id} deleted.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to delete quality record.",
    };
  }
}
