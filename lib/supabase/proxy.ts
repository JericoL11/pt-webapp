import { createServerClient } from "@supabase/ssr"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { ACTIVITY_COOKIE, isIdle } from "@/lib/auth/idle"
import type { Database } from "./database.types"
import { requirePublicEnv } from "./env"
import { websocketFallback } from "./node-websocket"
import { limitedFetch, withTimeLimit } from "./time-limit"

/** Shorter than the page's own limit: nothing at all is on screen until this check is done. */
const PROXY_LIMIT_MS = 5_000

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
    global: { fetch: limitedFetch },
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
  // When the database does not answer, nobody knows yet whether the session is good: let the request through. The page checks
  // again and shows "Try again", instead of sending a signed-in person to the login page.
  let signedIn: boolean
  try {
    const { data, error } = await withTimeLimit(supabase.auth.getClaims(), PROXY_LIMIT_MS)
    signedIn = Boolean(data?.claims?.sub) || isAuthRetryableFetchError(error)
  } catch {
    signedIn = true
  }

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
