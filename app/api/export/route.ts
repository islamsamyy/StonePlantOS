import { NextResponse, type NextRequest } from "next/server";
import Papa from "papaparse";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const EXPORT_MAX_ROWS = 5000;

function sanitizeCsvCell(value: unknown): unknown {
  if (typeof value !== "string") return value;
  // Neutralize spreadsheet formula prefixes while keeping pure negative numbers intact
  if (/^[=+\-@\t\r]/.test(value) && !/^-\d+(\.\d+)?$/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function sanitizeCsvRows(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  return rows.map((row) => {
    const safe: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      safe[k] = sanitizeCsvCell(v);
    }
    return safe;
  });
}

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
    const actor = await requireRole([
      "admin",
      "supervisor",
      "operator",
      "accountant",
      "viewer",
    ]);
    const dataset = request.nextUrl.searchParams.get("dataset") ?? "operations";
    if (!ALLOWED_DATASETS.has(dataset)) {
      return NextResponse.json(
        { error: `Unsupported dataset "${dataset}".` },
        { status: 400 }
      );
    }

    if (
      (dataset === "costing" || dataset === "orders") &&
      !["admin", "supervisor", "accountant"].includes(actor.role)
    ) {
      return NextResponse.json(
        { error: "Permission denied for financial/order dataset export." },
        { status: 403 }
      );
    }

    if (
      dataset === "audit_log" &&
      !["admin", "supervisor"].includes(actor.role)
    ) {
      return NextResponse.json(
        { error: "Permission denied for audit log export." },
        { status: 403 }
      );
    }

    const supabase = await createUserServerClient();
    let rows: Record<string, unknown>[] = [];

    switch (dataset) {
      case "operations": {
        const sp = request.nextUrl.searchParams;
        let qOps = supabase
          .from("operation_kpis")
          .select("*")
          .order("operation_id", { ascending: false });

        const status = sp.get("status");
        if (status && status !== "all") qOps = qOps.eq("status", status);

        const stone = sp.get("stone");
        if (stone && stone !== "all") qOps = qOps.ilike("stone_names", `%${stone}%`);

        const wire = sp.get("wire");
        if (wire && wire !== "all") qOps = qOps.eq("wire_serial", wire);

        const groove = sp.get("groove");
        if (groove && groove !== "all" && Number.isFinite(Number(groove))) {
          qOps = qOps.eq("groove_set", Number(groove));
        }

        const machine = sp.get("machine");
        if (machine && machine !== "all") qOps = qOps.eq("machine_code", machine);

        const q = sp.get("q")?.trim().replace(/[,()*%]/g, "");
        if (q) {
          const asNum = Number(q.replace(/^#/, ""));
          if (Number.isFinite(asNum) && asNum > 0) {
            qOps = qOps.or(
              `operation_id.eq.${asNum},wire_serial.ilike.%${q}%,stone_names.ilike.%${q}%,block_nos.ilike.%${q}%`
            );
          } else {
            qOps = qOps.or(
              `wire_serial.ilike.%${q}%,stone_names.ilike.%${q}%,block_nos.ilike.%${q}%,operator_start.ilike.%${q}%`
            );
          }
        }

        const { data } = await qOps.limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "wires": {
        const { data } = await supabase
          .from("wire_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "stones": {
        const { data } = await supabase
          .from("stone_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "operators": {
        const { data } = await supabase
          .from("operator_kpis")
          .select("*")
          .order("total_area_m2", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "downtime": {
        const { data } = await supabase
          .from("downtime_gaps")
          .select("*")
          .order("operation_id", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "data_checks": {
        const { data } = await supabase
          .from("data_checks")
          .select("*")
          .order("id", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "inventory": {
        const { data } = await supabase
          .from("inventory_items")
          .select("*")
          .order("sku", { ascending: true })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "work_orders": {
        const { data } = await supabase
          .from("work_orders")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "costing": {
        const { data } = await supabase
          .from("operation_cost_kpis")
          .select("*")
          .order("operation_id", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
        rows = (data ?? []) as Record<string, unknown>[];
        break;
      }
      case "orders": {
        const { data } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(EXPORT_MAX_ROWS);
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

    const csv = Papa.unparse(sanitizeCsvRows(rows));
    const filename = `wirecut_${dataset}_${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : "CSV export failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

