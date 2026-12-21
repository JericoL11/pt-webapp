import "server-only"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"

/**
 * Supabase client with the SECRET key. It bypasses Row Level Security.
 *
 * Use ONLY for auth.admin.* calls that no signed-in user may do for
 * themselves (creating a login, resetting a password, banning a user),
 * and only after requireRole(['admin']) has passed in the calling action.
 * Never use it to read or write business tables.
 */
export function createAdminClient() {
  const { url } = requirePublicEnv()
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) {
    throw new Error("Missing SUPABASE_SECRET_KEY in .env.local.")
  }

  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
