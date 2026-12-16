import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "../lib/db";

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

async function verifyAndSetSimplePasswords() {
  loadEnvLocal();
  const adminClient = createServiceRoleClient();

  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!defaultPassword) {
    throw new Error("Missing SEED_DEFAULT_PASSWORD in environment/.env.local");
  }

  const accounts = [
    {
      email: "admin@marbelila.com",
      password: process.env.SEED_ADMIN_PASSWORD ?? defaultPassword,
      fullName: "Plant Administrator",
      role: "admin",
    },
    {
      email: "supervisor@marbelila.com",
      password: process.env.SEED_SUPERVISOR_PASSWORD ?? defaultPassword,
      fullName: "Shift Supervisor",
      role: "supervisor",
    },
    {
      email: "operator@marbelila.com",
      password: process.env.SEED_OPERATOR_PASSWORD ?? defaultPassword,
      fullName: "Saw Operator",
      role: "operator",
    },
    {
      email: "accountant@marbelila.com",
      password: process.env.SEED_ACCOUNTANT_PASSWORD ?? defaultPassword,
      fullName: "Cost Accountant",
      role: "accountant",
    },
  ];

  const { data: listData } = await adminClient.auth.admin.listUsers();
  const usersByEmail = new Map(
    (listData?.users ?? []).map((u) => [u.email?.toLowerCase(), u])
  );

  for (const acc of accounts) {
    const existing = usersByEmail.get(acc.email.toLowerCase());
    if (existing) {
      await adminClient.auth.admin.updateUserById(existing.id, {
        password: acc.password,
        email_confirm: true,
      });
    } else {
      await adminClient.auth.admin.createUser({
        email: acc.email,
        password: acc.password,
        email_confirm: true,
        user_metadata: { full_name: acc.fullName },
      });
    }
  }

  // Verify sign-in with anon key
  const anonClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );

  for (const acc of accounts) {
    const { data, error } = await anonClient.auth.signInWithPassword({
      email: acc.email,
      password: acc.password,
    });
    if (error || !data.session) {
      throw new Error(`Sign-in verification failed for ${acc.email}: ${error?.message}`);
    }
    console.log(`✅ Verified signInWithPassword for ${acc.email}`);
  }
}

verifyAndSetSimplePasswords().catch((err) => {
  console.error(err);
  process.exit(1);
});

