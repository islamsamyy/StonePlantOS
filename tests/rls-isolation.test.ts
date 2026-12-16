import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../lib/database.types";

dns.setDefaultResultOrder("ipv4first");

function loadEnvLocal() {
  const candidates = [
    path.join(process.cwd(), ".env.local"),
    path.resolve(__dirname, "..", ".env.local"),
  ];
  const envPath = candidates.find((p) => fs.existsSync(p));
  if (!envPath) return;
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

const runLiveRls = process.env.RUN_RLS_INTEGRATION_TEST === "1";

describe.skipIf(!runLiveRls)("Postgres RLS Cross-Tenant Isolation", () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const adminDb = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const suffix = Date.now().toString(36);
  let tenantAId = "";
  let tenantBId = "";
  let userAId = "";
  let userBId = "";
  const machineACode = `MWS-RLSA-${suffix}`.toUpperCase();
  const machineBCode = `MWS-RLSB-${suffix}`.toUpperCase();
  const userAEmail = `rls-a-${suffix}@wirecut.test`;
  const userBEmail = `rls-b-${suffix}@wirecut.test`;
  const password = "TestPassword_123!";

  beforeAll(async () => {
    const { data: tA, error: eA } = await adminDb
      .from("tenants")
      .insert({ slug: `rls-a-${suffix}`, name: "RLS Test Factory A" })
      .select("id")
      .single();
    if (eA || !tA) throw new Error(`Failed to create Tenant A: ${eA?.message}`);
    tenantAId = tA.id;

    const { data: tB, error: eB } = await adminDb
      .from("tenants")
      .insert({ slug: `rls-b-${suffix}`, name: "RLS Test Factory B" })
      .select("id")
      .single();
    if (eB || !tB) throw new Error(`Failed to create Tenant B: ${eB?.message}`);
    tenantBId = tB.id;

    const { data: uA, error: ueA } = await adminDb.auth.admin.createUser({
      email: userAEmail,
      password,
      email_confirm: true,
      app_metadata: { role: "admin", tenant_id: tenantAId },
    });
    if (ueA || !uA.user) throw new Error(`Failed to create User A: ${ueA?.message}`);
    userAId = uA.user.id;

    const { data: uB, error: ueB } = await adminDb.auth.admin.createUser({
      email: userBEmail,
      password,
      email_confirm: true,
      app_metadata: { role: "admin", tenant_id: tenantBId },
    });
    if (ueB || !uB.user) throw new Error(`Failed to create User B: ${ueB?.message}`);
    userBId = uB.user.id;

    await adminDb.from("profiles").upsert([
      { id: userAId, email: userAEmail, full_name: "User A", role: "admin", is_active: true },
      { id: userBId, email: userBEmail, full_name: "User B", role: "admin", is_active: true },
    ]);

    await adminDb.from("memberships").insert([
      { user_id: userAId, tenant_id: tenantAId, role: "admin", is_active: true },
      { user_id: userBId, tenant_id: tenantBId, role: "admin", is_active: true },
    ]);

    await adminDb.from("machines").insert([
      { code: machineACode, name: "Saw A", tenant_id: tenantAId },
      { code: machineBCode, name: "Saw B", tenant_id: tenantBId },
    ]);

    await adminDb.from("settings").insert([
      { tenant_id: tenantAId, company_name: "Factory A" },
      { tenant_id: tenantBId, company_name: "Factory B" },
    ]);
  }, 30000);

  afterAll(async () => {
    if (machineACode && machineBCode) {
      await adminDb.from("machines").delete().in("code", [machineACode, machineBCode]);
    }
    if (tenantAId) await adminDb.from("tenants").delete().eq("id", tenantAId);
    if (tenantBId) await adminDb.from("tenants").delete().eq("id", tenantBId);
    if (userAId) await adminDb.auth.admin.deleteUser(userAId);
    if (userBId) await adminDb.auth.admin.deleteUser(userBId);
  }, 30000);

  it(
    "allows Tenant A user to read own rows and blocks SELECT/INSERT/UPDATE/DELETE on Tenant B",
    async () => {
    const clientA = createClient<Database>(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: signInErr } = await clientA.auth.signInWithPassword({
      email: userAEmail,
      password,
    });
    expect(signInErr).toBeNull();

    // 1. Can read own machine
    const { data: ownMachines, error: ownErr } = await clientA
      .from("machines")
      .select("code, tenant_id")
      .eq("code", machineACode);
    expect(ownErr).toBeNull();
    expect(ownMachines).toHaveLength(1);
    expect(ownMachines![0].tenant_id).toBe(tenantAId);

    // 2. Cannot read Tenant B's machine
    const { data: otherMachines, error: otherErr } = await clientA
      .from("machines")
      .select("code, tenant_id")
      .eq("code", machineBCode);
    expect(otherErr).toBeNull();
    expect(otherMachines).toEqual([]);

    // 3. Cannot read Tenant B's settings
    const { data: otherSettings } = await clientA
      .from("settings")
      .select("company_name, tenant_id")
      .eq("tenant_id", tenantBId);
    expect(otherSettings).toEqual([]);

    // 4. Cannot INSERT into Tenant B
    const { error: insertErr } = await clientA.from("machines").insert({
      code: `HACK-${suffix}`.toUpperCase(),
      name: "Hacked Saw",
      tenant_id: tenantBId,
    });
    expect(insertErr).not.toBeNull();

    // 5. Cannot UPDATE Tenant B's machine
    await clientA
      .from("machines")
      .update({ name: "Hacked Saw B" })
      .eq("code", machineBCode);

    const { data: verifyB } = await adminDb
      .from("machines")
      .select("name")
      .eq("code", machineBCode)
      .single();
    expect(verifyB?.name).toBe("Saw B");

    // 6. Cannot DELETE Tenant B's machine
    await clientA.from("machines").delete().eq("code", machineBCode);
    const { data: verifyStillExists } = await adminDb
      .from("machines")
      .select("code")
      .eq("code", machineBCode)
      .single();
    expect(verifyStillExists?.code).toBe(machineBCode);
  },
    30000
  );
});
