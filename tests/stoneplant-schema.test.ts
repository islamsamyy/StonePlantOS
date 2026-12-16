import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const MIGRATION_030_PATH = path.join(
  process.cwd(),
  "supabase/migrations/030_stoneplant_vertical_expansion.sql"
);

function readMigration030(): string {
  return fs.readFileSync(MIGRATION_030_PATH, "utf8");
}

describe("StonePlant OS migration 030_stoneplant_vertical_expansion.sql", () => {
  it("exists at supabase/migrations/030_stoneplant_vertical_expansion.sql", () => {
    expect(fs.existsSync(MIGRATION_030_PATH)).toBe(true);
  });

  it("extends public.machines with machine_type, stage_type, input_mode, rate overrides, and consumable_profile", () => {
    const sql = readMigration030();
    expect(sql).toMatch(/ALTER TABLE\s+public\.machines/i);
    for (const col of [
      "machine_type",
      "stage_type",
      "input_mode",
      "depreciation_per_h",
      "labour_rate_per_h",
      "consumable_profile",
    ]) {
      expect(sql).toContain(col);
    }
    expect(sql).toContain("'multi_wire'");
    expect(sql).toContain("'gang_saw'");
    expect(sql).toContain("'mono_wire'");
    expect(sql).toContain("'block_cutter'");
    expect(sql).toContain("'resin_line'");
    expect(sql).toContain("'polisher'");
    expect(sql).toContain("'bush_hammer'");
    expect(sql).toContain("'bridge_saw'");
    expect(sql).toContain("'cnc_waterjet'");
    expect(sql).toContain("'sawing'");
    expect(sql).toContain("'plc_csv'");
    expect(sql).toContain("'tablet_manual'");
    expect(sql).toContain("'hybrid'");
  });

  it("extends public.raw_blocks with gross dimensions and pre-sawing landed cost columns", () => {
    const sql = readMigration030();
    expect(sql).toMatch(/ALTER TABLE\s+public\.raw_blocks/i);
    for (const col of [
      "gross_length_mm",
      "gross_width_mm",
      "gross_height_mm",
      "transport_cost",
      "squaring_cost",
    ]) {
      expect(sql).toContain(col);
    }
  });

  it("extends public.slab_bundles with lineage, current_stage, is_serialized, and expanded status check", () => {
    const sql = readMigration030();
    expect(sql).toMatch(/ALTER TABLE\s+public\.slab_bundles/i);
    for (const col of ["parent_bundle_id", "current_stage", "is_serialized"]) {
      expect(sql).toContain(col);
    }
    for (const status of [
      "'in_stock'",
      "'in_process'",
      "'reserved'",
      "'consumed'",
      "'shipped'",
    ]) {
      expect(sql).toContain(status);
    }
    expect(sql).not.toMatch(/~[*]?\s*'[^']*\\b[^']*'/);
    expect(sql).toContain("'\\ystatus\\y'");
    expect(sql).toContain("'\\ycurrent_stage\\y'");
    expect(sql).toMatch(
      /ALTER TABLE\s+public\.slab_bundles\s+DROP CONSTRAINT IF EXISTS\s+slab_bundles_status_check/i
    );
  });

  it("creates public.slabs with generated net_area_m2 and composite UNIQUE(tenant_id, slab_code)", () => {
    const sql = readMigration030();
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS\s+public\.slabs/i);
    for (const col of [
      "tenant_id",
      "slab_code",
      "bundle_id",
      "slab_index",
      "net_length_mm",
      "net_width_mm",
      "thickness_mm",
      "net_area_m2",
      "grade",
      "current_stage",
      "defect_notes",
      "photo_url",
      "status",
    ]) {
      expect(sql).toContain(col);
    }
    expect(sql).toMatch(/GENERATED ALWAYS AS/i);
    expect(sql).toMatch(/UNIQUE\s*\(\s*tenant_id\s*,\s*slab_code\s*\)/i);
  });

  it("creates public.stage_runs, public.stage_run_inputs, and public.stage_consumptions", () => {
    const sql = readMigration030();
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS\s+public\.stage_runs/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS\s+public\.stage_run_inputs/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS\s+public\.stage_consumptions/i);

    // stage_runs columns + tenant-scoped natural key + composite machines FK
    for (const col of [
      "run_code",
      "machine_code",
      "stage_type",
      "operator_id",
      "shift_id",
      "started_at",
      "ended_at",
      "duration_hours",
      "meter_area_m2",
      "power_kwh",
      "status",
      "source",
      "legacy_operation_id",
    ]) {
      expect(sql).toContain(col);
    }
    expect(sql).toMatch(/UNIQUE\s*\(\s*tenant_id\s*,\s*run_code\s*\)/i);
    expect(sql).toMatch(
      /FOREIGN KEY\s*\(\s*tenant_id\s*,\s*machine_code\s*\)\s*REFERENCES\s+public\.machines\s*\(\s*tenant_id\s*,\s*code\s*\)/i
    );

    // stage_run_inputs columns
    for (const col of [
      "stage_run_id",
      "raw_block_id",
      "bundle_id",
      "slab_id",
      "input_slabs_count",
      "output_slabs_count",
      "broken_count",
      "input_area_m2",
      "output_area_m2",
      "new_grade",
      "output_order_line_id",
      "delivered_area_m2",
    ]) {
      expect(sql).toContain(col);
    }

    // stage_consumptions columns
    for (const col of [
      "inventory_item_id",
      "qty_used",
      "unit_cost_snapshot",
      "notes",
    ]) {
      expect(sql).toContain(col);
    }
  });

  it("enables tenant-scoped RLS policies and record_audit_log() triggers on all 4 new tables", () => {
    const sql = readMigration030();
    const newTables = [
      "slabs",
      "stage_runs",
      "stage_run_inputs",
      "stage_consumptions",
    ];

    expect(sql).toContain("current_tenant_id()");
    expect(sql).toContain("get_my_tenant_role(tenant_id)");
    expect(sql).toContain("record_audit_log()");

    for (const tbl of newTables) {
      expect(sql).toMatch(
        new RegExp(`ALTER TABLE\\s+public\\.${tbl}\\s+ENABLE ROW LEVEL SECURITY`, "i")
      );
      expect(sql).toMatch(
        new RegExp(`ON\\s+public\\.${tbl}\\s+FOR SELECT`, "i")
      );
      expect(sql).toMatch(
        new RegExp(`ON\\s+public\\.${tbl}\\s+FOR INSERT`, "i")
      );
      expect(sql).toMatch(
        new RegExp(`ON\\s+public\\.${tbl}\\s+FOR UPDATE`, "i")
      );
      expect(sql).toMatch(
        new RegExp(
          `ON\\s+public\\.${tbl}\\s+FOR DELETE[\\s\\S]*?IN\\s*\\(\\s*'admin'\\s*,\\s*'supervisor'\\s*\\)`,
          "i"
        )
      );
      expect(sql).toMatch(
        new RegExp(`CREATE TRIGGER\\s+trg_audit_${tbl}\\b[\\s\\S]*?ON\\s+public\\.${tbl}\\s+FOR EACH ROW EXECUTE FUNCTION\\s+public\\.record_audit_log\\(\\)`, "i")
      );
    }
  });
});
