import "server-only"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"
import { websocketFallback } from "./node-websocket"
import { limitedFetch } from "./time-limit"

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Runs as the signed-in user (session cookie), so Row Level Security applies.
 *
 * Reads cookies, so call it at request time, inside <Suspense> when rendering.
 * Create one per request; never keep it in a module-level variable.
 */
export async function createClient() {
  const { url, key } = requirePublicEnv()
  const cookieStore = await cookies()

  return createServerClient<Database>(url, key, {
    ...websocketFallback,
    global: { fetch: limitedFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore: proxy.ts refreshes the session cookie.
        }
      },
    },
  })
}
