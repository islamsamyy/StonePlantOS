import "../lib/supabase/ws-polyfill";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import Papa from "papaparse";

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

async function run() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  console.log("1. Updating settings table slab_factor = 52...");
  const { error: settingsErr } = await supabase
    .from("settings")
    .update({ slab_factor: 52 })
    .eq("id", 1);
  if (settingsErr) {
    console.error("Settings update error:", settingsErr);
  } else {
    console.log("✅ settings slab_factor updated to 52");
  }

  console.log("2. Updating all existing operation_stones slab_factor = 52...");
  const { error: stoneFactorErr } = await supabase
    .from("operation_stones")
    .update({ slab_factor: 52 })
    .neq("id", 0);
  if (stoneFactorErr) {
    console.error("Stone factor update error:", stoneFactorErr);
  } else {
    console.log("✅ operation_stones default slab_factor updated to 52");
  }

  console.log("3. Fixing corrupted block dimensions from sample-operations-log.csv...");
  const csvPath = path.join(process.cwd(), "samples/sample-operations-log.csv");
  const text = fs.readFileSync(csvPath, "utf8");
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });

  let updatedCount = 0;
  for (const row of parsed.data) {
    const opId = Number(row["Operation ID"]?.trim());
    const blockNo = row["Block No."]?.trim() || null;
    const stoneName = row["Stone Name"]?.trim();
    const len = Number(row["Length (mm)"]?.trim());
    const wid = Number(row["Width (mm)"]?.trim());
    const hei = Number(row["Height (mm)"]?.trim());

    if (opId && !isNaN(len) && !isNaN(wid) && !isNaN(hei)) {
      let query = supabase
        .from("operation_stones")
        .update({
          length_mm: len,
          width_mm: wid,
          height_mm: hei,
          slab_factor: 52,
        })
        .eq("operation_id", opId);

      if (blockNo) {
        query = query.eq("block_no", blockNo);
      } else if (stoneName) {
        query = query.eq("stone_name", stoneName);
      }

      const { error: updErr } = await query;
      if (!updErr) updatedCount++;
    }
  }

  console.log(`✅ Fixed dimensions for ${updatedCount} stone rows in Supabase.`);

  // Verify OP #110 specifically
  const { data: op110Stones } = await supabase
    .from("operation_stones")
    .select("operation_id, block_no, stone_name, length_mm, width_mm, height_mm, slab_factor, area_m2")
    .eq("operation_id", 110);
  console.log("Verification for OP #110 in database:", op110Stones);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
