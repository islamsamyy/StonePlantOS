import { evaluatePmTask, type MachineCumulativeUsage, type PmTaskInput } from "./maintenance-engine";
import { predictWireRemainingLife } from "./wire-life";

export type AlertCategory =
  | "maintenance"
  | "wire"
  | "inventory"
  | "orders"
  | "data_quality";

export type AlertSeverity = "critical" | "warning" | "info";

export interface SmartAlert {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  detail: string;
  href: string;
  badge?: string;
  timestamp?: string | null;
}

export interface AlertSummaryCounts {
  total: number;
  critical: number;
  warning: number;
  info: number;
  byCategory: Record<AlertCategory, number>;
}

export interface SmartAlertInputs {
  dataChecks: Array<{
    id: number;
    check_name: string;
    severity: string;
    message: string;
    op_id: number | null;
    created_at: string | null;
  }>;
  pmTasks: PmTaskInput[];
  machineUsageByCode: Record<string, MachineCumulativeUsage>;
  wires: Array<{
    id: number;
    serial: string | null;
    brand: string | null;
    status: string | null;
    initial_bead_mm: number | null;
    min_bead_mm: number | null;
    current_bead_mm: number | null;
    total_area_m2: number | null;
  }>;
  inventoryItems: Array<{
    id: number;
    sku: string;
    name: string;
    qty_on_hand: number;
    min_qty: number;
    unit: string | null;
  }>;
  openOrders: Array<{
    id: number;
    order_number: string;
    status: string;
    due_date: string | null;
    customer_name?: string | null;
  }>;
  nowMs?: number;
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const CATEGORY_RANK: Record<AlertCategory, number> = {
  maintenance: 0,
  wire: 1,
  orders: 2,
  inventory: 3,
  data_quality: 4,
};

/**
 * Pure, deterministic Smart Alert Center aggregator.
 * Combines live PM overdue tasks, wire bead life warnings, inventory ROP/stockouts,
 * overdue/at-risk customer orders, and open data quality checks.
 */
export function buildSmartAlerts(inputs: SmartAlertInputs): {
  alerts: SmartAlert[];
  counts: AlertSummaryCounts;
} {
  const nowMs = inputs.nowMs ?? Date.now();
  const alerts: SmartAlert[] = [];

  // 1. Preventive Maintenance (Overdue & Due Soon)
  for (const task of inputs.pmTasks) {
    if (task.status === "completed" || task.status === "cancelled") continue;
    const usage = inputs.machineUsageByCode[task.machine_code] ?? {
      totalHours: 0,
      totalAreaM2: 0,
    };
    const evaluated = evaluatePmTask(task, usage, nowMs);
    if (evaluated.dueState === "overdue") {
      alerts.push({
        id: `pm:${task.id}`,
        category: "maintenance",
        severity: "critical",
        title: `PM Overdue: ${task.title}`,
        detail: `${Math.round(evaluated.progressPct)}% of ${task.interval_value} ${evaluated.unitLabel} interval reached on ${task.machine_code}.`,
        href: "/dashboard/maintenance",
        badge: task.machine_code,
        timestamp: task.last_completed_at ?? task.created_at,
      });
    } else if (evaluated.dueState === "due_soon") {
      alerts.push({
        id: `pm:${task.id}`,
        category: "maintenance",
        severity: "warning",
        title: `PM Due Soon: ${task.title}`,
        detail: `${evaluated.remainingValue.toFixed(1)} ${evaluated.unitLabel} remaining (${Math.round(evaluated.progressPct)}% elapsed).`,
        href: "/dashboard/maintenance",
        badge: task.machine_code,
        timestamp: task.last_completed_at ?? task.created_at,
      });
    }
  }

  // 2. Diamond Wire Remaining Life
  for (const wire of inputs.wires) {
    if ((wire.status ?? "").toLowerCase() === "retired") continue;
    const pred = predictWireRemainingLife({
      initialBeadMm: wire.initial_bead_mm,
      minBeadMm: wire.min_bead_mm,
      currentBeadMm: wire.current_bead_mm,
      totalAreaM2: wire.total_area_m2,
      dbStatus: wire.status,
    });
    const label = wire.serial || `Wire #${wire.id}`;
    if (pred.urgency === "retire") {
      alerts.push({
        id: `wire:${wire.id}`,
        category: "wire",
        severity: "critical",
        title: `Wire End-of-Life: ${label}`,
        detail: `${pred.lifeRemainingPct.toFixed(0)}% bead life left (${pred.currentBeadMm.toFixed(2)} mm vs ${pred.minBeadMm.toFixed(2)} mm min).`,
        href: "/dashboard/wires",
        badge: wire.brand || label,
      });
    } else if (pred.urgency === "inspect") {
      alerts.push({
        id: `wire:${wire.id}`,
        category: "wire",
        severity: "warning",
        title: `Inspect Wire Wear: ${label}`,
        detail: `${pred.lifeRemainingPct.toFixed(0)}% bead life remaining${pred.estimatedRemainingM2 !== null ? ` (~${Math.round(pred.estimatedRemainingM2)} m² est.)` : ""}.`,
        href: "/dashboard/wires",
        badge: wire.brand || label,
      });
    }
  }

  // 3. Inventory Stockouts & Reorder Points
  for (const item of inputs.inventoryItems) {
    if (item.min_qty <= 0 && item.qty_on_hand > 0) continue;
    const unit = item.unit || "pcs";
    if (item.qty_on_hand <= 0) {
      alerts.push({
        id: `inv:${item.id}`,
        category: "inventory",
        severity: "critical",
        title: `Stockout: ${item.name}`,
        detail: `0 ${unit} on hand (min threshold ${item.min_qty} ${unit}). Immediate reorder required.`,
        href: "/dashboard/inventory",
        badge: item.sku,
      });
    } else if (item.qty_on_hand <= item.min_qty) {
      alerts.push({
        id: `inv:${item.id}`,
        category: "inventory",
        severity: "warning",
        title: `Low Stock: ${item.name}`,
        detail: `${item.qty_on_hand} ${unit} left (at or below min ${item.min_qty} ${unit}).`,
        href: "/dashboard/inventory",
        badge: item.sku,
      });
    }
  }

  // 4. Overdue & Due-Soon Customer Orders
  const twoDaysMs = 48 * 3600 * 1000;
  for (const order of inputs.openOrders) {
    if (
      order.status === "dispatched" ||
      order.status === "cancelled" ||
      !order.due_date
    ) {
      continue;
    }
    const dueMs = Date.parse(order.due_date);
    if (!Number.isFinite(dueMs)) continue;
    const diffMs = dueMs - nowMs;
    if (diffMs < 0) {
      const daysLate = Math.max(1, Math.ceil(Math.abs(diffMs) / (86400 * 1000)));
      alerts.push({
        id: `order:${order.id}`,
        category: "orders",
        severity: "critical",
        title: `Overdue Order: ${order.order_number}`,
        detail: `${daysLate}d past due (${order.due_date})${order.customer_name ? ` — ${order.customer_name}` : ""} · Status: ${order.status}.`,
        href: "/dashboard/orders",
        badge: order.order_number,
        timestamp: order.due_date,
      });
    } else if (diffMs <= twoDaysMs) {
      alerts.push({
        id: `order:${order.id}`,
        category: "orders",
        severity: "warning",
        title: `Order Due Soon: ${order.order_number}`,
        detail: `Due ${order.due_date}${order.customer_name ? ` — ${order.customer_name}` : ""} · Status: ${order.status}.`,
        href: "/dashboard/orders",
        badge: order.order_number,
        timestamp: order.due_date,
      });
    }
  }

  // 5. Open Data Quality & Anomaly Checks
  for (const check of inputs.dataChecks) {
    const sevNorm = (check.severity ?? "").toLowerCase();
    const severity: AlertSeverity =
      sevNorm === "error" || sevNorm === "critical"
        ? "critical"
        : sevNorm === "warning" || sevNorm === "check"
          ? "warning"
          : "info";
    alerts.push({
      id: `dq:${check.id}`,
      category: "data_quality",
      severity,
      title: check.check_name || "Data Quality Anomaly",
      detail: check.message || "Review flagged operation data.",
      href: check.op_id
        ? `/dashboard/operations/${check.op_id}`
        : "/dashboard/data-quality",
      badge: check.op_id ? `OP #${check.op_id}` : "DQ",
      timestamp: check.created_at,
    });
  }

  alerts.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    const catDiff = CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category];
    if (catDiff !== 0) return catDiff;
    return a.id.localeCompare(b.id);
  });

  const byCategory: Record<AlertCategory, number> = {
    maintenance: 0,
    wire: 0,
    inventory: 0,
    orders: 0,
    data_quality: 0,
  };
  let critical = 0;
  let warning = 0;
  let info = 0;
  for (const a of alerts) {
    byCategory[a.category] += 1;
    if (a.severity === "critical") critical += 1;
    else if (a.severity === "warning") warning += 1;
    else info += 1;
  }

  return {
    alerts,
    counts: {
      total: alerts.length,
      critical,
      warning,
      info,
      byCategory,
    },
  };
}
