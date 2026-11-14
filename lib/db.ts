import "@/lib/supabase/ws-polyfill";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getServerEnv } from "@/lib/env";

/**
 * Server-only privileged Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * NEVER import this file in a Client Component.
 * Use ONLY after an explicit role check (e.g. import RPC, storage upload, or admin user management)
 * or when reading aggregate KPI views during initial server rendering before user bootstrap.
 */
export function createServiceRoleClient() {
  const env = getServerEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}

