import { evaluatePmTask, type MachineCumulativeUsage, type PmTaskInput } from "./maintenance-engine";
import { predictWireRemainingLife } from "./wire-life";
import { normalizeTorqueToPct } from "./analytics/predictive-maintenance";
import { createTranslator, translateStatus, type Locale } from "./i18n";

export type AlertCategory =
  | "maintenance"
  | "wire"
  | "inventory"
  | "orders"
  | "data_quality"
  | "anomaly";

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
  recentOperationAnomalies?: Array<{
    operation_id: number;
    machine_code?: string | null;
    started_at?: string | null;
    avg_line_speed_m_s?: number | null;
    recipe_line_speed_m_s?: number | null;
    actual_wire_per_m2?: number | null;
    planned_wire_per_m2?: number | null;
    motor_peaks?: Array<{
      motor: string;
      maxTempC: number | null;
      maxTorquePct: number | null;
    }>;
  }>;
  wireGuardEvents?: Array<{
    id: number;
    operation_id: number | null;
    machine_code: string | null;
    source: string;
    risk_score: number;
    risk_level: string;
    depth_mm?: number | null;
    reasons_en?: string[] | null;
    reasons_ar?: string[] | null;
    triggered_at?: string | null;
  }>;
  anomalyThresholds?: {
    minLineSpeedRatioPct?: number;
    wireOveruseWarnPct?: number;
    maxWirePerM2?: number;
    motorTempWarnC?: number;
    motorTempCritC?: number;
    motorTorqueWarnPct?: number;
    motorTorqueCritPct?: number;
  };
  nowMs?: number;
  locale?: Locale;
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const CATEGORY_RANK: Record<AlertCategory, number> = {
  anomaly: 0,
  maintenance: 1,
  wire: 2,
  orders: 3,
  inventory: 4,
  data_quality: 5,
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
  const locale: Locale = inputs.locale ?? "en";
  const t = createTranslator(locale);
  const alerts: SmartAlert[] = [];

  // 1. Preventive Maintenance (Overdue & Due Soon)
  for (const task of inputs.pmTasks) {
    if (task.status === "completed" || task.status === "cancelled") continue;
    const usage = inputs.machineUsageByCode[task.machine_code] ?? {
      totalHours: 0,
      totalAreaM2: 0,
    };
    const evaluated = evaluatePmTask(task, usage, nowMs);
    const unitLabel =
      locale === "ar" && evaluated.unitLabel === "days"
        ? "يوم"
        : evaluated.unitLabel;
    if (evaluated.dueState === "overdue") {
      alerts.push({
        id: `pm:${task.id}`,
        category: "maintenance",
        severity: "critical",
        title: t("alerts.msg.pmOverdueTitle", { title: task.title }),
        detail: t("alerts.msg.pmOverdueDetail", {
          pct: Math.round(evaluated.progressPct),
          interval: task.interval_value,
          unit: unitLabel,
          machine: task.machine_code,
        }),
        href: "/dashboard/maintenance",
        badge: task.machine_code,
        timestamp: task.last_completed_at ?? task.created_at,
      });
    } else if (evaluated.dueState === "due_soon") {
      alerts.push({
        id: `pm:${task.id}`,
        category: "maintenance",
        severity: "warning",
        title: t("alerts.msg.pmDueSoonTitle", { title: task.title }),
        detail: t("alerts.msg.pmDueSoonDetail", {
          remaining: evaluated.remainingValue.toFixed(1),
          unit: unitLabel,
          pct: Math.round(evaluated.progressPct),
        }),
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
        title: t("alerts.msg.wireRetireTitle", { label }),
        detail: t("alerts.msg.wireRetireDetail", {
          pct: pred.lifeRemainingPct.toFixed(0),
          current: pred.currentBeadMm.toFixed(2),
          min: pred.minBeadMm.toFixed(2),
        }),
        href: "/dashboard/wires",
        badge: wire.brand || label,
      });
    } else if (pred.urgency === "inspect") {
      const est =
        pred.estimatedRemainingM2 !== null
          ? t("alerts.msg.wireEstM2", { m2: Math.round(pred.estimatedRemainingM2) })
          : "";
      alerts.push({
        id: `wire:${wire.id}`,
        category: "wire",
        severity: "warning",
        title: t("alerts.msg.wireInspectTitle", { label }),
        detail: t("alerts.msg.wireInspectDetail", {
          pct: pred.lifeRemainingPct.toFixed(0),
          est,
        }),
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
        title: t("alerts.msg.stockoutTitle", { name: item.name }),
        detail: t("alerts.msg.stockoutDetail", { unit, min: item.min_qty }),
        href: "/dashboard/inventory",
        badge: item.sku,
      });
    } else if (item.qty_on_hand <= item.min_qty) {
      alerts.push({
        id: `inv:${item.id}`,
        category: "inventory",
        severity: "warning",
        title: t("alerts.msg.lowStockTitle", { name: item.name }),
        detail: t("alerts.msg.lowStockDetail", {
          qty: item.qty_on_hand,
          unit,
          min: item.min_qty,
        }),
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
    const customer = order.customer_name ? ` — ${order.customer_name}` : "";
    const localizedStatus = translateStatus(order.status, locale);
    if (diffMs < 0) {
      const daysLate = Math.max(1, Math.ceil(Math.abs(diffMs) / (86400 * 1000)));
      alerts.push({
        id: `order:${order.id}`,
        category: "orders",
        severity: "critical",
        title: t("alerts.msg.orderOverdueTitle", { order: order.order_number }),
        detail: t("alerts.msg.orderOverdueDetail", {
          days: daysLate,
          dueDate: order.due_date,
          customer,
          status: localizedStatus,
        }),
        href: "/dashboard/orders",
        badge: order.order_number,
        timestamp: order.due_date,
      });
    } else if (diffMs <= twoDaysMs) {
      alerts.push({
        id: `order:${order.id}`,
        category: "orders",
        severity: "warning",
        title: t("alerts.msg.orderDueSoonTitle", { order: order.order_number }),
        detail: t("alerts.msg.orderDueSoonDetail", {
          dueDate: order.due_date,
          customer,
          status: localizedStatus,
        }),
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
      title: check.check_name || t("alerts.msg.dqTitle"),
      detail: check.message || t("alerts.msg.dqDetail"),
      href: check.op_id
        ? `/dashboard/operations/${check.op_id}`
        : "/dashboard/data-quality",
      badge: check.op_id ? `OP #${check.op_id}` : "DQ",
      timestamp: check.created_at,
    });
  }

  // 6. Telemetry & Process Anomalies (Line-Speed Drop, Motor Temp/Torque Outliers, Wire Overuse)
  const th = {
    minSpeedPct: inputs.anomalyThresholds?.minLineSpeedRatioPct ?? 80,
    wireOverusePct: inputs.anomalyThresholds?.wireOveruseWarnPct ?? 15,
    maxWirePerM2: inputs.anomalyThresholds?.maxWirePerM2 ?? 20,
    tempWarn: inputs.anomalyThresholds?.motorTempWarnC ?? 70,
    tempCrit: inputs.anomalyThresholds?.motorTempCritC ?? 85,
    torqueWarn: inputs.anomalyThresholds?.motorTorqueWarnPct ?? 80,
    torqueCrit: inputs.anomalyThresholds?.motorTorqueCritPct ?? 95,
  };

  for (const op of inputs.recentOperationAnomalies ?? []) {
    const machine = op.machine_code || "MWS-01";
    // 6a. Line-speed drop vs recipe
    if (
      op.avg_line_speed_m_s !== null &&
      op.avg_line_speed_m_s !== undefined &&
      op.recipe_line_speed_m_s !== null &&
      op.recipe_line_speed_m_s !== undefined &&
      op.recipe_line_speed_m_s > 0
    ) {
      const ratioPct = (op.avg_line_speed_m_s / op.recipe_line_speed_m_s) * 100;
      if (ratioPct < th.minSpeedPct) {
        alerts.push({
          id: `anom:speed:${op.operation_id}`,
          category: "anomaly",
          severity: ratioPct < Math.max(50, th.minSpeedPct - 15) ? "critical" : "warning",
          title: t("alerts.msg.anomSpeedTitle", { opId: op.operation_id }),
          detail: t("alerts.msg.anomSpeedDetail", {
            actual: op.avg_line_speed_m_s.toFixed(2),
            recipe: op.recipe_line_speed_m_s.toFixed(2),
            ratio: Math.round(ratioPct),
            min: th.minSpeedPct,
          }),
          href: `/dashboard/operations/${op.operation_id}`,
          badge: `OP #${op.operation_id}`,
          timestamp: op.started_at ?? null,
        });
      }
    }

    // 6b. Motor temperature & torque outliers
    for (const mp of op.motor_peaks ?? []) {
      if (mp.maxTempC !== null && mp.maxTempC >= th.tempWarn) {
        const isCrit = mp.maxTempC >= th.tempCrit;
        alerts.push({
          id: `anom:temp:${op.operation_id}:${mp.motor}`,
          category: "anomaly",
          severity: isCrit ? "critical" : "warning",
          title: t("alerts.msg.anomTempTitle", {
            motor: mp.motor,
            opId: op.operation_id,
          }),
          detail: t("alerts.msg.anomTempDetail", {
            temp: mp.maxTempC.toFixed(1),
            machine,
            limit: isCrit ? th.tempCrit : th.tempWarn,
          }),
          href: "/dashboard/machine-health",
          badge: `${machine} · ${mp.motor}`,
          timestamp: op.started_at ?? null,
        });
      }
      const normalizedTorquePct = normalizeTorqueToPct(mp.maxTorquePct);
      if (normalizedTorquePct !== null && normalizedTorquePct >= th.torqueWarn) {
        const isCrit = normalizedTorquePct >= th.torqueCrit;
        alerts.push({
          id: `anom:torque:${op.operation_id}:${mp.motor}`,
          category: "anomaly",
          severity: isCrit ? "critical" : "warning",
          title: t("alerts.msg.anomTorqueTitle", {
            motor: mp.motor,
            opId: op.operation_id,
          }),
          detail: t("alerts.msg.anomTorqueDetail", {
            torque: normalizedTorquePct.toFixed(1),
            machine,
            limit: isCrit ? th.torqueCrit : th.torqueWarn,
          }),
          href: "/dashboard/machine-health",
          badge: `${machine} · ${mp.motor}`,
          timestamp: op.started_at ?? null,
        });
      }
    }

    // 6c. Wire consumption above plan or plant limit
    if (op.actual_wire_per_m2 !== null && op.actual_wire_per_m2 !== undefined && op.actual_wire_per_m2 > 0) {
      const refPlan =
        op.planned_wire_per_m2 && op.planned_wire_per_m2 > 0
          ? op.planned_wire_per_m2
          : th.maxWirePerM2;
      const deltaPct = ((op.actual_wire_per_m2 - refPlan) / refPlan) * 100;
      const exceededPlan =
        op.planned_wire_per_m2 && op.planned_wire_per_m2 > 0
          ? deltaPct >= th.wireOverusePct
          : op.actual_wire_per_m2 > th.maxWirePerM2;
      if (exceededPlan) {
        alerts.push({
          id: `anom:wire:${op.operation_id}`,
          category: "anomaly",
          severity: deltaPct >= th.wireOverusePct * 2 || op.actual_wire_per_m2 > th.maxWirePerM2 * 1.25 ? "critical" : "warning",
          title: t("alerts.msg.anomWireTitle", { opId: op.operation_id }),
          detail: t("alerts.msg.anomWireDetail", {
            actual: op.actual_wire_per_m2.toFixed(2),
            plan: refPlan.toFixed(2),
            delta: Math.max(1, Math.round(deltaPct)),
          }),
          href: `/dashboard/operations/${op.operation_id}`,
          badge: `OP #${op.operation_id}`,
          timestamp: op.started_at ?? null,
        });
      }
    }
  }

  // 7. Wire Break Guard Live Alerts & CSV Near-Misses
  for (const wge of inputs.wireGuardEvents ?? []) {
    const isCrit = wge.risk_level === "critical";
    const isWarn = wge.risk_level === "warning";
    if (!isCrit && !isWarn) continue;
    const isLive = wge.source === "live";
    const machine = wge.machine_code || "MWS-01";
    const depthTxt =
      wge.depth_mm !== null && wge.depth_mm !== undefined
        ? ` @ ${Math.round(wge.depth_mm)}mm`
        : "";
    const reason =
      locale === "ar"
        ? (wge.reasons_ar && wge.reasons_ar[0]) ||
          (wge.reasons_en && wge.reasons_en[0]) ||
          "تم رصد عدم استقرار في إشارات السلك"
        : (wge.reasons_en && wge.reasons_en[0]) ||
          "Wire stability anomaly detected";

    alerts.push({
      id: `wbg:${wge.id}`,
      category: isCrit ? "anomaly" : "wire",
      severity: isCrit ? "critical" : "warning",
      title:
        locale === "ar"
          ? isLive
            ? `إنذار انقطاع سلك مباشر (${machine} · خطورة ${Math.round(wge.risk_score)}%)`
            : `إنذار قريب لانقطاع السلك — عملية #${wge.operation_id ?? "?"} (${Math.round(wge.risk_score)}%)`
          : isLive
            ? `Live Wire Break Risk (${machine} · Score ${Math.round(wge.risk_score)}%)`
            : `Wire Break Near-Miss — OP #${wge.operation_id ?? "?"} (Score ${Math.round(wge.risk_score)}%)`,
      detail: `${reason}${depthTxt}`,
      href:
        isLive || !wge.operation_id
          ? "/dashboard/wire-guard"
          : `/dashboard/operations/${wge.operation_id}`,
      badge: wge.operation_id ? `${machine} · OP #${wge.operation_id}` : machine,
      timestamp: wge.triggered_at ?? null,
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
    anomaly: 0,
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
