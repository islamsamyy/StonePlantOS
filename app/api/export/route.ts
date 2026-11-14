import { NextResponse, type NextRequest } from "next/server";
import Papa from "papaparse";
import { requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const ALLOWED_DATASETS = new Set([
  "operations",
  "wires",
  "stones",
  "operators",
  "downtime",
  "data_checks",
  "inventory",
  "work_orders",
  "costing",
  "orders",
  "audit_log",
]);

export async function GET(request: NextRequest) {
  try {
    await requireRole(["admin", "supervisor", "operator", "accountant", "viewer"]);
    const dataset = request.nextUrl.searchParams.get("dataset") ?? "operations";
    if (!ALLOWED_DATASETS.has(dataset)) {
      return NextResponse.json(
        { error: `Unsupported dataset "${dataset}".` },
        { status: 400 }
      );
    }

    const supabase = await createUserServerClient();
    let rows: Record<string, unknown>[] = [];

    switch (dataset) {
      case "operations": {
        const { data } = await supabase
          .from("operation_kpis")
          .select("*")
          .order("operation_id", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "wires": {
        const { data } = await supabase
          .from("wire_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "stones": {
        const { data } = await supabase
          .from("stone_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "operators": {
        const { data } = await supabase
          .from("operator_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "downtime": {
        const { data } = await supabase
          .from("downtime_gaps")
          .select("*")
          .order("operation_id", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "data_checks": {
        const { data } = await supabase
          .from("data_checks")
          .select("*")
          .order("id", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "inventory": {
        const { data } = await supabase
          .from("inventory_items")
          .select("*")
          .order("sku", { ascending: true });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "work_orders": {
        const { data } = await supabase
          .from("work_orders")
          .select("*")
          .order("created_at", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "costing": {
        const { data } = await supabase
          .from("operation_cost_kpis")
          .select("*")
          .order("operation_id", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "orders": {
        const { data } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false });
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "audit_log": {
        const { data } = await supabase
          .from("audit_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
    }

    const csv = Papa.unparse(rows);
    const filename = `wirecut_${dataset}_${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "CSV export failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

