-- =============================================================================
-- StonePlant OS — Migration 033: Amortized Wire Costing & Chronological Guard
-- =============================================================================
-- 1. Updates public.operation_cost_kpis to compute wire_cost using amortized
--    spool cost per m2:
--      (spool_length_m * wire_price_per_m / spool_total_area_m2) * op.area_m2
--    instead of multiplying spool travel meters (ok.line_m) by wire_price_per_m.
-- =============================================================================

CREATE OR REPLACE VIEW public.operation_cost_kpis
WITH (security_invoker = true)
AS
WITH default_costs AS (
  SELECT
    COALESCE(wire_price_per_m, 18.50) AS wire_price_per_m,
    COALESCE(electricity_price_per_kwh, 0.14) AS electricity_price_per_kwh,
    COALESCE(labour_rate_per_h, 32.00) AS labour_rate_per_h,
    COALESCE(depreciation_per_h, 45.00) AS depreciation_per_h,
    COALESCE(selling_price_per_m2, 68.00) AS selling_price_per_m2
  FROM public.cost_inputs
  WHERE stone_id IS NULL
  LIMIT 1
),
op_stone_rates AS (
  SELECT
    ok.operation_id,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.wire_price_per_m, dc.wire_price_per_m, 18.50)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.wire_price_per_m), 18.50)
    END AS eff_wire_price_per_m,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.electricity_price_per_kwh, dc.electricity_price_per_kwh, 0.14)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.electricity_price_per_kwh), 0.14)
    END AS eff_elec_price_per_kwh,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.labour_rate_per_h, dc.labour_rate_per_h, 32.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.labour_rate_per_h), 32.00)
    END AS eff_labour_rate_per_h,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.depreciation_per_h, dc.depreciation_per_h, 45.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.depreciation_per_h), 45.00)
    END AS eff_depr_per_h,
    CASE
      WHEN SUM(os.area_m2) > 0 THEN
        SUM(os.area_m2 * COALESCE(ci.selling_price_per_m2, dc.selling_price_per_m2, 68.00)) / SUM(os.area_m2)
      ELSE COALESCE(MAX(dc.selling_price_per_m2), 68.00)
    END AS eff_selling_price_per_m2
  FROM public.operation_kpis ok
  LEFT JOIN public.operation_stones os ON os.operation_id = ok.operation_id
  LEFT JOIN public.cost_inputs ci ON ci.stone_id = os.stone_id
  LEFT JOIN default_costs dc ON true
  GROUP BY ok.operation_id
),
wire_amortized AS (
  SELECT
    ok.operation_id,
    CASE
      WHEN COALESCE(ok.area_m2, 0) > 0 THEN
        ok.area_m2 * (
          (COALESCE(w.initial_length_m, 1000.0) * r.eff_wire_price_per_m)
          / GREATEST(COALESCE(wk.total_area_m2, 1568.4), 1.0)
        )
      ELSE 0.0
    END AS amortized_wire_cost
  FROM public.operation_kpis ok
  JOIN op_stone_rates r ON r.operation_id = ok.operation_id
  LEFT JOIN public.operation_wire ow ON ow.operation_id = ok.operation_id
  LEFT JOIN public.wires w ON w.id = ow.wire_id
  LEFT JOIN public.wire_kpis wk ON wk.wire_id = w.id
)
SELECT
  ok.operation_id,
  ok.started_at,
  ok.status,
  ok.stone_names,
  ok.wire_serial,
  ok.area_m2,
  ok.hours,
  ok.line_m,
  ok.power_used_kwh,
  wa.amortized_wire_cost AS wire_cost,
  (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) AS power_cost,
  (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) AS labour_cost,
  (COALESCE(ok.hours, 0) * r.eff_depr_per_h) AS depreciation_cost,
  (
    wa.amortized_wire_cost +
    (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) +
    (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) +
    (COALESCE(ok.hours, 0) * r.eff_depr_per_h)
  ) AS total_cost,
  CASE
    WHEN ok.area_m2 > 0 THEN
      (
        wa.amortized_wire_cost +
        (COALESCE(ok.power_used_kwh, 0) * r.eff_elec_price_per_kwh) +
        (COALESCE(ok.hours, 0) * r.eff_labour_rate_per_h) +
        (COALESCE(ok.hours, 0) * r.eff_depr_per_h)
      ) / ok.area_m2
    ELSE NULL
  END AS cost_per_m2,
  (COALESCE(ok.area_m2, 0) * r.eff_selling_price_per_m2) AS estimated_revenue
FROM public.operation_kpis ok
JOIN op_stone_rates r ON r.operation_id = ok.operation_id
JOIN wire_amortized wa ON wa.operation_id = ok.operation_id;
