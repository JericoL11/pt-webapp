import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"
import { websocketFallback } from "./node-websocket"

/**
 * Used by proxy.ts only. Refreshes the Supabase session cookie when it is about to expire
 * and reports whether a session exists. This is an optimistic check: pages, Server Actions
 * and Route Handlers always verify again through lib/dal.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = requirePublicEnv()
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(url, key, {
    ...websocketFallback,
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
      },
    },
  })

  // getClaims() checks the token signature and refreshes an expired session.
  const { data } = await supabase.auth.getClaims()
  return { response, signedIn: Boolean(data?.claims?.sub) }
}
