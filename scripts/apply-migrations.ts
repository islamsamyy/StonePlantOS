import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";

dns.setDefaultResultOrder("ipv4first");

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

loadEnvLocal();

const PROJECT_REF = "grmxwrrdlsgwbonskiyf";
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!ACCESS_TOKEN) {
  console.error("Missing SUPABASE_ACCESS_TOKEN env var");
  process.exit(1);
}

async function runQuery(label: string, sql: string) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    }
  );

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`[${label}] HTTP ${res.status}: ${text}`);
  }
  console.log(`✅ Applied ${label} (HTTP ${res.status})`);
  return text;
}

async function main() {
  const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
  const filterArg = process.argv[2];
  const allFiles = [
    "001_schema.sql",
    "002_machine_logs.sql",
    "003_production_erp_rls.sql",
    "004_advisor_hardening.sql",
    "005_service_role_rpc_fix.sql",
    "006_machine_log_kpi_visibility.sql",
    "007_update_slab_factor_52.sql",
    "008_architecture_hardening.sql",
    "009_order_rpc_and_batch_lineage.sql",
    "010_operator_sheet_fields.sql",
    "011_operation_stops.sql",
    "012_friday_downtime_logic.sql",
    "013_shifts_and_operator_logs.sql",
    "014_platform_settings.sql",
    "015_telemetry_summary.sql",
    "016_block_yard_slabs_and_or.sql",
    "017_operation_aborted_status.sql",
    "018_roller_groove_module.sql",
    "019_ai_agent_memory.sql",
    "020_groove_sheet_operator_log.sql",
    "021_roller_engineering_specs.sql",
    "022_offline_sync_idempotency.sql",
    "023_lean_manufacturing_suite.sql",
    "024_wire_break_guard.sql",
  ];
  const files = filterArg ? allFiles.filter((f) => f.includes(filterArg)) : allFiles;

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, "utf8");
    await runQuery(file, sql);
  }

  // Verify tables and views created
  const verifyOut = await runQuery(
    "verify_schema",
    `SELECT table_name, table_type
     FROM information_schema.tables
     WHERE table_schema = 'public'
     ORDER BY table_type, table_name;`
  );
  console.log("Public schema objects:", verifyOut);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
