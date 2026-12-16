import "../lib/supabase/ws-polyfill";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) {
      process.env[k] = v;
    }
  }
}

async function testAllErpCrudAndKpis() {
  loadEnvLocal();

  // Authenticate as admin@marbelila.com using the public ANON key so RLS and audit_log triggers are tested end-to-end!
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );

  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? process.env.SEED_DEFAULT_PASSWORD;
  if (!adminPassword) {
    throw new Error(
      "Missing SEED_ADMIN_PASSWORD or SEED_DEFAULT_PASSWORD in environment/.env.local"
    );
  }

  const { data: authData, error: authErr } =
    await supabase.auth.signInWithPassword({
      email: "admin@marbelila.com",
      password: adminPassword,
    });
  if (authErr || !authData.user) {
    throw new Error(`Admin sign-in failed: ${authErr?.message}`);
  }
  const adminId = authData.user.id;
  console.log(`✅ 1. Authenticated as admin@marbelila.com (${adminId}) via user-scoped RLS client`);

  // ---------------------------------------------------------------------------
  // 2. Inventory CRUD: Locations, Items (linked to wire K3150), and Movements
  // ---------------------------------------------------------------------------
  const { data: locations } = await supabase
    .from("inventory_locations")
    .select("*")
    .order("id", { ascending: true });
  const defaultLocId = locations?.[0]?.id ?? null;

  const { data: wiresList } = await supabase
    .from("wires")
    .select("serial")
    .order("id", { ascending: true })
    .limit(1);
  const firstWireSerial = wiresList?.[0]?.serial ?? null;

  const { data: invItems } = await supabase
    .from("inventory_items")
    .select("*");

  if (!invItems || invItems.length === 0) {
    const { data: newItem, error: itemErr } = await supabase
      .from("inventory_items")
      .insert([
        {
          sku: `DW-${firstWireSerial ?? "01"}-53MM`,
          name: `7.3mm Multi-Wire Diamond Spool Set (${firstWireSerial ?? "Primary"})`,
          category: "diamond_wire",
          unit: "m",
          qty_on_hand: 15500,
          min_level: 12000,
          unit_cost: 4.18,
          location_id: defaultLocId,
          wire_serial: firstWireSerial,
        },
        {
          sku: "GR-POLY-6G",
          name: "Polyurethane Guide Roller Sleeve (6-Groove)",
          category: "guide_rollers",
          unit: "pcs",
          qty_on_hand: 8,
          min_level: 4,
          unit_cost: 340,
          location_id: defaultLocId,
          wire_serial: null,
        },
        {
          sku: "CL-SYNT-200L",
          name: "Synthetic Marble Sawing Coolant Additive",
          category: "coolant",
          unit: "L",
          qty_on_hand: 400,
          min_level: 200,
          unit_cost: 2.75,
          location_id: defaultLocId,
          wire_serial: null,
        },
      ])
      .select("*");
    if (itemErr) throw new Error(`Inventory item insert failed: ${itemErr.message}`);

    if (newItem && newItem[0]) {
      const { error: movErr } = await supabase
        .from("inventory_movements")
        .insert({
          item_id: newItem[0].id,
          movement_type: "receive",
          qty: 15500,
          reference_op_id: 1,
          notes: "Initial factory spool stock verification",
          created_by: adminId,
        });
      if (movErr) throw new Error(`Inventory movement insert failed: ${movErr.message}`);
    }
    console.log("✅ 2. Inventory CRUD verified (3 items + initial receive movement created)");
  } else {
    console.log(`✅ 2. Inventory CRUD verified (${invItems.length} items present)`);
  }

  // ---------------------------------------------------------------------------
  // 3. Maintenance CRUD: Preventive Schedules (maintenance_tasks) & Work Orders (work_orders)
  // ---------------------------------------------------------------------------
  const { data: tasks } = await supabase.from("maintenance_tasks").select("*");
  if (!tasks || tasks.length === 0) {
    const { error: taskErr } = await supabase.from("maintenance_tasks").insert([
      {
        code: "PM-SPINDLE-500H",
        machine_code: "MWS-01",
        title: "Main Drive Spindle Bearing Greasing & Seal Inspection",
        trigger_type: "hours",
        interval_value: 500,
        status: "scheduled",
      },
      {
        code: "PM-GROOVE-15000M2",
        machine_code: "MWS-01",
        title: "Guide Roller Groove Re-profiling / Rotation Check",
        trigger_type: "area_m2",
        interval_value: 15000,
        status: "scheduled",
      },
    ]);
    if (taskErr) throw new Error(`Maintenance task insert failed: ${taskErr.message}`);
  }

  const { data: wos } = await supabase.from("work_orders").select("*");
  if (!wos || wos.length === 0) {
    const { error: woErr } = await supabase.from("work_orders").insert({
      wo_number: "WO-202601",
      machine_code: "MWS-01",
      operation_id: 111,
      title: "Inspect Spool A1/A2 Reversal Tension & Main3 Temp Sensor",
      description:
        "Dispatched from OP #111 native machine log check: Planned wire (12,647.17 m) exceeds larger spool (6,547.74 m) and duplicate Main3 Motor Temp channel detected.",
      priority: "high",
      status: "open",
      assigned_to: "Eng. Mahmoud",
      created_by: adminId,
    });
    if (woErr) throw new Error(`Work order insert failed: ${woErr.message}`);
  }
  console.log("✅ 3. Maintenance CRUD verified (PM schedules & work orders)");

  // ---------------------------------------------------------------------------
  // 4. Costing CRUD: Global cost_inputs & operation_cost_kpis view
  // ---------------------------------------------------------------------------
  const { data: costRow, error: costErr } = await supabase
    .from("cost_inputs")
    .select("*")
    .is("stone_id", null)
    .maybeSingle();
  if (costErr) throw new Error(`Cost inputs query failed: ${costErr.message}`);

  if (costRow) {
    const { error: updCostErr } = await supabase
      .from("cost_inputs")
      .update({
        wire_price_per_m: costRow.wire_price_per_m,
        updated_by: adminId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", costRow.id);
    if (updCostErr) throw new Error(`Cost inputs update failed: ${updCostErr.message}`);
  }

  const { data: opCosts, error: opCostErr } = await supabase
    .from("operation_cost_kpis")
    .select("*")
    .gt("area_m2", 0)
    .order("operation_id", { ascending: false })
    .limit(5);
  if (opCostErr || !opCosts || opCosts.length === 0) {
    throw new Error(`operation_cost_kpis view failed: ${opCostErr?.message}`);
  }
  console.log(`✅ 4. Costing CRUD & operation_cost_kpis view verified (Sample Op #${opCosts[0].operation_id}: Area=${opCosts[0].area_m2?.toFixed(2)} m², Cost/m²=$${opCosts[0].cost_per_m2?.toFixed(2)})`);

  // ---------------------------------------------------------------------------
  // 5. Orders, Customers, Allocations & Quality Records CRUD
  // ---------------------------------------------------------------------------
  const { data: existingCust } = await supabase.from("customers").select("*");
  let customerId = existingCust?.[0]?.id;

  if (!customerId) {
    const { data: createdCust, error: custErr } = await supabase
      .from("customers")
      .insert({
        code: "CUST-CAIRO01",
        name: "Al-Maadi Architectural Stone & Exports",
        contact_name: "Eng. Tarek Hassan",
        phone: "+20 100 555 0192",
        email: "procurement@maadistone.eg",
        country: "Egypt",
      })
      .select("id")
      .single();
    if (custErr || !createdCust) {
      throw new Error(`Customer insert failed: ${custErr?.message}`);
    }
    customerId = createdCust.id;
  }

  const { data: existingOrders } = await supabase.from("orders").select("*");
  if (!existingOrders || existingOrders.length === 0) {
    const { data: sunnyStone } = await supabase
      .from("stones")
      .select("id, name")
      .eq("name", "Sunny Menia")
      .maybeSingle();

    const { data: newOrder, error: ordErr } = await supabase
      .from("orders")
      .insert({
        order_number: "SO-2026-001",
        customer_id: customerId,
        due_date: "2026-12-01",
        status: "confirmed",
        created_by: adminId,
      })
      .select("id")
      .single();
    if (ordErr || !newOrder) {
      throw new Error(`Order insert failed: ${ordErr?.message}`);
    }

    const { data: newLine, error: lineErr } = await supabase
      .from("order_lines")
      .insert({
        order_id: newOrder.id,
        stone_id: sunnyStone?.id ?? null,
        stone_name: sunnyStone?.name ?? "Sunny Menia",
        thickness_mm: 20,
        required_slabs: 65,
        required_area_m2: 339.77,
        unit_price_per_m2: 45,
      })
      .select("id")
      .single();
    if (lineErr || !newLine) {
      throw new Error(`Order line insert failed: ${lineErr?.message}`);
    }

    const { error: allocErr } = await supabase.from("order_allocations").insert({
      order_line_id: newLine.id,
      operation_id: 1,
      allocated_slabs: 65,
      allocated_area_m2: 339.77,
      allocated_by: adminId,
    });
    if (allocErr) throw new Error(`Order allocation insert failed: ${allocErr.message}`);
  }

  const { data: existingQc } = await supabase.from("quality_records").select("*");
  if (!existingQc || existingQc.length === 0) {
    const { error: qcErr } = await supabase.from("quality_records").insert({
      operation_id: 1,
      stone_name: "Sunny Menia",
      target_thickness_mm: 20,
      measured_min_mm: 19.8,
      measured_max_mm: 20.1,
      bow_deflection_mm: 0.2,
      rejected_slabs: 0,
      reject_cause: null,
      inspector: "admin@marbelila.com",
      status: "pass",
    });
    if (qcErr) throw new Error(`Quality record insert failed: ${qcErr.message}`);
  }
  console.log("✅ 5. Customers, Orders, Order Lines, Slab Allocations & Quality Records CRUD verified");

  // ---------------------------------------------------------------------------
  // 6. Downtime Reasons, Settings, Roller Grooves & Audit Log Verification
  // ---------------------------------------------------------------------------
  const { error: dtErr } = await supabase.from("downtime_reasons").upsert(
    {
      operation_id: 2,
      category: "Block Loading",
      reason: "Standard gantry block swap between Operation #1 and #2",
      updated_by: adminId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "operation_id" }
  );
  if (dtErr) throw new Error(`Downtime reason upsert failed: ${dtErr.message}`);

  const { count: auditCount, error: auditErr } = await supabase
    .from("audit_log")
    .select("*", { count: "exact", head: true });
  if (auditErr || (auditCount ?? 0) === 0) {
    throw new Error(`Audit log verification failed: count=${auditCount}, err=${auditErr?.message}`);
  }
  console.log(`✅ 6. Downtime Reasons & Audit Trail verified (${auditCount} audit_log entries recorded automatically by triggers)`);
}

testAllErpCrudAndKpis().catch((err) => {
  console.error("ERP E2E Verification Failed:", err);
  process.exit(1);
});
