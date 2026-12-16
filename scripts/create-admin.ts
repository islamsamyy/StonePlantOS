import fs from "node:fs";
import path from "node:path";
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

async function createDefaultAccounts() {
  loadEnvLocal();
  const supabase = createServiceRoleClient();

  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!defaultPassword) {
    throw new Error(
      "Missing SEED_DEFAULT_PASSWORD (or role-specific SEED_*_PASSWORD) in environment/.env.local"
    );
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

  const { data: existingList } = await supabase.auth.admin.listUsers();
  const existingByEmail = new Map(
    (existingList?.users ?? []).map((u) => [u.email?.toLowerCase(), u])
  );

  for (const acc of accounts) {
    const existing = existingByEmail.get(acc.email.toLowerCase());
    let userId: string;

    if (existing) {
      userId = existing.id;
      await supabase.auth.admin.updateUserById(userId, {
        password: acc.password,
        email_confirm: true,
        user_metadata: { full_name: acc.fullName },
      });
      console.log(`Updated existing auth user: ${acc.email} (${userId})`);
    } else {
      const { data: created, error: createErr } =
        await supabase.auth.admin.createUser({
          email: acc.email,
          password: acc.password,
          email_confirm: true,
          user_metadata: { full_name: acc.fullName },
        });
      if (createErr || !created.user) {
        throw new Error(
          `Failed to create user ${acc.email}: ${createErr?.message}`
        );
      }
      userId = created.user.id;
      console.log(`Created auth user: ${acc.email} (${userId})`);
    }

    const { error: profErr } = await supabase.from("profiles").upsert({
      id: userId,
      email: acc.email,
      full_name: acc.fullName,
      role: acc.role,
      is_active: true,
      updated_at: new Date().toISOString(),
    });
    if (profErr) {
      throw new Error(
        `Failed to upsert profile for ${acc.email}: ${profErr.message}`
      );
    }
    console.log(`✅ Provisioned [${acc.role.toUpperCase()}] ${acc.email}`);
  }
}

createDefaultAccounts().catch((err) => {
  console.error(err);
  process.exit(1);
});

