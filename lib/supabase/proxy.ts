import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { ACTIVITY_COOKIE, isIdle } from "@/lib/auth/idle"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"
import { websocketFallback } from "./node-websocket"

/**
 * Used by proxy.ts only. Refreshes the Supabase session cookie when it is about to expire
 * signs out a session left idle too long,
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
  let signedIn = Boolean(data?.claims?.sub)

  // Left idle too long (for example the browser was closed): end this session before the page is served.
  let idle = false
  if (signedIn && isIdle(request.cookies.get(ACTIVITY_COOKIE)?.value, Date.now())) {
    await supabase.auth.signOut({ scope: "local" })
    request.cookies.delete(ACTIVITY_COOKIE)
    response.cookies.delete(ACTIVITY_COOKIE)
    signedIn = false
    idle = true
  }

  return { response, signedIn, idle }
}
