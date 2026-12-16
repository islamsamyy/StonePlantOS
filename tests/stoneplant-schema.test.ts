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

const MIGRATION_031_PATH = path.join(
  process.cwd(),
  "supabase/migrations/031_stoneplant_rpcs_and_views.sql"
);

function readMigration031(): string {
  return fs.readFileSync(MIGRATION_031_PATH, "utf8");
}

describe("StonePlant OS migration 031_stoneplant_rpcs_and_views.sql", () => {
  it("exists at supabase/migrations/031_stoneplant_rpcs_and_views.sql", () => {
    expect(fs.existsSync(MIGRATION_031_PATH)).toBe(true);
  });

  it("defines SECURITY INVOKER split_bundle RPC with serialization and count guards", () => {
    const sql = readMigration031();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.split_bundle\s*\(\s*p_bundle_id\s+bigint\s*,\s*p_slabs_to_split\s+integer\s*,\s*p_new_grade\s+text\s+DEFAULT\s+NULL\s*,\s*p_new_stage\s+text\s+DEFAULT\s+NULL\s*\)\s*RETURNS\s+bigint/i
    );
    expect(sql).toMatch(/split_bundle[\s\S]*?SECURITY INVOKER/i);
    expect(sql).toContain("is_serialized");
    expect(sql).toContain("p_slabs_to_split <= 0");
    expect(sql).toContain("p_slabs_to_split >= ");
    expect(sql).toContain("parent_bundle_id");
    expect(sql).toContain("'-S'");
  });

  it("defines SECURITY INVOKER serialize_bundle_to_slabs RPC with guards and -L01 code generation", () => {
    const sql = readMigration031();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.serialize_bundle_to_slabs\s*\(\s*p_bundle_id\s+bigint\s*,\s*p_default_length_mm\s+numeric\s*,\s*p_default_width_mm\s+numeric\s*\)\s*RETURNS\s+integer/i
    );
    expect(sql).toMatch(/serialize_bundle_to_slabs[\s\S]*?SECURITY INVOKER/i);
    expect(sql).toContain("INSERT INTO public.slabs");
    expect(sql).toContain("'-L'");
    expect(sql).toContain("LPAD(");
    expect(sql).toContain("is_serialized = true");
  });

  it("creates sync_serialized_bundle() trigger function and trg_sync_serialized_bundle on public.slabs", () => {
    const sql = readMigration031();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.sync_serialized_bundle\s*\(\s*\)\s*RETURNS\s+trigger/i
    );
    expect(sql).toMatch(
      /CREATE TRIGGER\s+trg_sync_serialized_bundle\s+AFTER\s+INSERT\s+OR\s+UPDATE\s+OR\s+DELETE\s+ON\s+public\.slabs/i
    );
    expect(sql).toContain("grade <> 'broken'");
    expect(sql).toContain("status <> 'scrapped'");
  });

  it("creates bundle_cost_kpis view with security_invoker = true, volume-weighted block allocation, quarry_prep precedence, power fallback, and NULLIF guards", () => {
    const sql = readMigration031();
    expect(sql).toMatch(
      /CREATE OR REPLACE VIEW\s+public\.bundle_cost_kpis\s+WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i
    );
    expect(sql).toContain("block_landed_cost");
    expect(sql).toContain("sawing_cost");
    expect(sql).toContain("downstream_cost");
    expect(sql).toContain("effective_cost_per_m2");
    expect(sql).toMatch(/area_m2[^*\n]*\*\s*[^\n;]*thickness_mm/i);
    expect(sql).toContain("'quarry_prep'");
    expect(sql).toContain("squaring_cost");
    expect(sql).toMatch(/power_rating_kw[^*\n]*\*\s*[^\n;]*duration_hours/i);
    expect(sql).toMatch(/NULLIF\s*\([^)]*,\s*0\s*\)/i);
  });

  it("creates slab_cost_kpis view with security_invoker = true and NULLIF division guards", () => {
    const sql = readMigration031();
    expect(sql).toMatch(
      /CREATE OR REPLACE VIEW\s+public\.slab_cost_kpis\s+WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i
    );
    expect(sql).toContain("net_area_m2");
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION\s+public\.split_bundle/i);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION\s+public\.serialize_bundle_to_slabs/i);
    expect(sql).toMatch(/GRANT SELECT ON\s+public\.bundle_cost_kpis/i);
    expect(sql).toMatch(/GRANT SELECT ON\s+public\.slab_cost_kpis/i);
  });
});

const MIGRATION_032_PATH = path.join(
  process.cwd(),
  "supabase/migrations/032_stoneplant_hardening.sql"
);

const NEXT_CONFIG_PATH = path.join(process.cwd(), "next.config.ts");

function readMigration032(): string {
  return fs.readFileSync(MIGRATION_032_PATH, "utf8");
}

describe("StonePlant OS migration 032_stoneplant_hardening.sql", () => {
  it("exists at supabase/migrations/032_stoneplant_hardening.sql", () => {
    expect(fs.existsSync(MIGRATION_032_PATH)).toBe(true);
  });

  it("extends offline_sync_receipts and inventory_items CHECK constraints", () => {
    const sql = readMigration032();
    expect(sql).toContain("offline_sync_receipts_mutation_type_check");
    expect(sql).toContain("'stage_run_complete'");

    expect(sql).toContain("inventory_items_category_check");
    for (const cat of [
      "'resin_epoxy'",
      "'fiber_mesh'",
      "'polishing_abrasives'",
      "'cutting_blades'",
    ]) {
      expect(sql).toContain(cat);
    }
  });

  it("adds cross-tenant FK guard trigger on slabs, stage_run_inputs, and stage_consumptions and hardens apply_inventory_movement()", () => {
    const sql = readMigration032();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.enforce_stoneplant_tenant_match/i
    );
    expect(sql).toMatch(
      /CREATE TRIGGER\s+trg_enforce_slabs_tenant_match\s+BEFORE INSERT OR UPDATE ON\s+public\.slabs/i
    );
    expect(sql).toMatch(
      /CREATE TRIGGER\s+trg_enforce_stage_run_inputs_tenant_match\s+BEFORE INSERT OR UPDATE ON\s+public\.stage_run_inputs/i
    );
    expect(sql).toMatch(
      /CREATE TRIGGER\s+trg_enforce_stage_consumptions_tenant_match\s+BEFORE INSERT OR UPDATE ON\s+public\.stage_consumptions/i
    );

    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.apply_inventory_movement/i
    );
    expect(sql).toContain("AND tenant_id = NEW.tenant_id");
  });

  it("defines SECURITY INVOKER complete_stage_run(p_payload jsonb) RPC with tenant ownership, breakage, split_bundle, and inventory deduction", () => {
    const sql = readMigration032();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION\s+public\.complete_stage_run\s*\(\s*p_payload\s+jsonb\s*\)\s*RETURNS\s+jsonb/i
    );
    expect(sql).toMatch(/complete_stage_run[\s\S]*?SECURITY INVOKER/i);
    expect(sql).toContain("public.current_tenant_id()");
    expect(sql).toContain("public.get_my_tenant_role(");
    expect(sql).toContain("INSERT INTO public.stage_runs");
    expect(sql).toContain("INSERT INTO public.stage_run_inputs");
    expect(sql).toContain("INSERT INTO public.stage_consumptions");
    expect(sql).toContain("INSERT INTO public.inventory_movements");
    expect(sql).toContain("public.split_bundle(");
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION\s+public\.complete_stage_run\s*\(\s*jsonb\s*\)\s+TO\s+authenticated/i);
  });

  it("hardens bundle_cost_kpis with area fallback denominator and non-MWS raw_block_id handling", () => {
    const sql = readMigration032();
    expect(sql).toMatch(
      /CREATE OR REPLACE VIEW\s+public\.bundle_cost_kpis\s+WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i
    );
    expect(sql).toContain("sri.output_area_m2");
    expect(sql).toContain("sri.input_area_m2");
    expect(sql).toContain("sb.area_m2");
    expect(sql).toContain("block_sawing_stage_costs");
    expect(sql).toContain("'quarry_prep'");
  });

  it("allows same-origin camera access in next.config.ts Permissions-Policy", () => {
    const cfg = fs.readFileSync(NEXT_CONFIG_PATH, "utf8");
    expect(cfg).toContain("Permissions-Policy");
    expect(cfg).toContain("camera=(self)");
  });
});
