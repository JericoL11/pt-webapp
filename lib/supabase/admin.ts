import "server-only"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"
import { websocketFallback } from "./node-websocket"

/**
 * Supabase client with the SECRET key. It bypasses Row Level Security.
 *
 * Use ONLY for:
 *  - auth.admin.* calls that no signed-in user may do for themselves (creating a login,
 *    banning a user), after requireRole(['admin']) has passed in the calling action;
 *  - the forgot-password flow (features/auth/auth.actions.ts): the begin_/finish_password_reset
 *    functions and auth.admin.generateLink({ type: 'recovery' }). That flow runs for signed-out
 *    visitors, so it is rate limited in Postgres and always answers the same way.
 * Never use it to read or write business tables.
 */
export function createAdminClient() {
  const { url } = requirePublicEnv()
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) {
    throw new Error("Missing SUPABASE_SECRET_KEY in .env.local.")
  }

  return createClient<Database>(url, secretKey, {
    ...websocketFallback,
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
