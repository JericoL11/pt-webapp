import { createBrowserClient } from "@supabase/ssr"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"

/**
 * Supabase client for Client Components (the browser).
 * Use sparingly: reads and writes normally go through Server Components and
 * Server Actions. Runs as the signed-in user, so Row Level Security applies.
 */
export function createClient() {
  const { url, key } = requirePublicEnv()
  return createBrowserClient<Database>(url, key)
}
